# Immediate Account Deletion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a localized, immediately destructive account-deletion action to the bottom of More that removes the authenticated user's remote account/data and cleans the current device.

**Architecture:** An App Check-protected Firebase callable derives the UID exclusively from authentication, recursively deletes the user Firestore tree and legacy UID-owned backend records, and deletes Firebase Auth last. A focused mobile service calls the backend and, only after remote success, best-effort clears reminders, GoFit AsyncStorage keys, the secure session identifier, and the local Firebase session. `MoreScreen` owns only confirmation, duplicate-request prevention, and error presentation.

**Tech Stack:** React Native, TypeScript, Firebase JS SDK, Firebase Admin/Functions v2, AsyncStorage, Expo Notifications, Jest, Node test runner, i18next.

---

## File Structure

- Create `functions/src/accountDeletion.js`: remote deletion orchestration with injected Admin Auth and Firestore dependencies.
- Create `functions/src/__tests__/accountDeletion.test.js`: unit coverage for deletion ordering, scope, idempotency, and failures.
- Modify `functions/src/index.js`: expose the authenticated, App Check-protected callable wrapper.
- Create `functions/src/__tests__/accountDeletionFunction.test.js`: callable-boundary coverage for auth/App Check enforcement and authenticated UID forwarding.
- Create `src/services/accountDeletion.ts`: callable invocation and post-success local cleanup.
- Create `src/services/__tests__/accountDeletion.test.ts`: callable and local-cleanup behavior.
- Modify `src/screens/more/MoreScreen.tsx`: confirmation UI, in-flight guard, final danger-zone row, and error alert.
- Modify `src/screens/more/__tests__/MoreScreen.test.tsx`: confirmation, cancel, success/failure, duplicate press, and row order.
- Modify `src/i18n/en.json`, `src/i18n/ru.json`, and `src/i18n/he.json`: localized deletion labels and messages.
- Modify GoFit wiki backend/index/log pages: durable account-deletion architecture and verification routing.

### Task 1: Remote deletion orchestration

**Files:**

- Create: `functions/src/accountDeletion.js`
- Create: `functions/src/__tests__/accountDeletion.test.js`

- [ ] **Step 1: Write failing backend orchestration tests**

Create Node tests that inject fake Firestore/Auth dependencies and assert:

```js
await deleteAccountData({ auth, db, uid: 'user-1' });

assert.deepEqual(events, [
  'recursiveDelete:users/user-1',
  'delete:userEntitlements/user-1',
  'delete:testerAccess/user-1',
  'query:googlePlaySubscriptions:uid:user-1',
  'bulkDelete:googlePlaySubscriptions/sub-1',
  'bulkClose',
  'authDelete:user-1',
]);
```

Add separate tests proving an empty subscription query succeeds, Firestore failure prevents Auth deletion, and Auth failure is propagated after Firestore cleanup.

- [ ] **Step 2: Run the backend orchestration test and verify RED**

Run: `node --test functions/src/__tests__/accountDeletion.test.js`

Expected: FAIL because `../accountDeletion` does not exist.

- [ ] **Step 3: Implement minimal remote deletion orchestration**

Implement and export:

```js
async function deleteQueryDocuments(db, query) {
  const snapshot = await query.get();
  if (snapshot.empty) return;

  const writer = db.bulkWriter();
  snapshot.docs.forEach((document) => writer.delete(document.ref));
  await writer.close();
}

async function deleteAccountData({ auth, db, uid }) {
  const userRef = db.collection('users').doc(uid);
  await db.recursiveDelete(userRef);

  await Promise.all([
    db.collection('userEntitlements').doc(uid).delete(),
    db.collection('testerAccess').doc(uid).delete(),
    deleteQueryDocuments(db, db.collection('googlePlaySubscriptions').where('uid', '==', uid)),
  ]);

  await auth.deleteUser(uid);
}

module.exports = { deleteAccountData, deleteQueryDocuments };
```

- [ ] **Step 4: Run the backend orchestration test and verify GREEN**

Run: `node --test functions/src/__tests__/accountDeletion.test.js`

Expected: all account deletion orchestration tests pass.

- [ ] **Step 5: Commit the remote orchestration slice**

```powershell
git add functions/src/accountDeletion.js functions/src/__tests__/accountDeletion.test.js
git commit -m "feat(functions): orchestrate account data deletion"
```

### Task 2: Protected Firebase callable

**Files:**

- Modify: `functions/src/index.js`
- Create: `functions/src/__tests__/accountDeletionFunction.test.js`

- [ ] **Step 1: Write failing callable-boundary tests**

Mock `firebase-admin`, Functions v2 wrappers, scheduler, params, and `../accountDeletion`. Require `functions/src/index.js`, then verify:

```js
assert.equal(functions.deleteAccount.options.enforceAppCheck, true);
await assert.rejects(() => functions.deleteAccount.handler({}), { code: 'unauthenticated' });
await assert.rejects(() => functions.deleteAccount.handler({ auth: { uid: 'user-1' } }), {
  code: 'failed-precondition',
});
assert.deepEqual(await functions.deleteAccount.handler({ auth: { uid: 'user-1' }, app: {} }), {
  ok: true,
});
assert.deepEqual(deleteCalls, [{ auth: adminAuth, db, uid: 'user-1' }]);
```

- [ ] **Step 2: Run the callable-boundary test and verify RED**

Run: `node --test functions/src/__tests__/accountDeletionFunction.test.js`

Expected: FAIL because `deleteAccount` is not exported.

- [ ] **Step 3: Add the callable wrapper**

Import `deleteAccountData`, then add:

```js
exports.deleteAccount = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAuth(request);
  requireAppCheck(request);

  await deleteAccountData({ auth: admin.auth(), db, uid: request.auth.uid });
  return { ok: true };
});
```

- [ ] **Step 4: Run all Functions tests**

Run: `node --test functions/src/__tests__/*.test.js`

Expected: all Functions tests pass.

- [ ] **Step 5: Commit the callable slice**

```powershell
git add functions/src/index.js functions/src/__tests__/accountDeletionFunction.test.js
git commit -m "feat(functions): expose protected account deletion"
```

### Task 3: Mobile deletion service and local cleanup

**Files:**

- Create: `src/services/accountDeletion.ts`
- Create: `src/services/__tests__/accountDeletion.test.ts`

- [ ] **Step 1: Write failing mobile service tests**

Mock Firebase Functions, Firebase Auth, AsyncStorage, reminder services, and session security. Test that `deleteAccount()`:

```ts
await deleteAccount();

expect(mockHttpsCallable).toHaveBeenCalledWith(expect.anything(), 'deleteAccount');
expect(mockCallable).toHaveBeenCalledTimes(1);
expect(mockCancelWaterReminders).toHaveBeenCalledTimes(1);
expect(mockCancelWeightReminder).toHaveBeenCalledTimes(1);
expect(mockAsyncStorage.multiRemove).toHaveBeenCalledWith([
  'gofit:user:user-1',
  'gofit:day:user-1:2026-07-17',
]);
expect(mockClearLocalSessionId).toHaveBeenCalledTimes(1);
expect(mockSignOut).toHaveBeenCalledWith(expect.anything());
```

Also assert that remote failure performs no local cleanup, non-`gofit:` keys remain, and a rejected reminder/cache/session cleanup still results in local Firebase sign-out without rejecting a remotely successful deletion.

- [ ] **Step 2: Run the mobile service test and verify RED**

Run: `npx jest --runTestsByPath src/services/__tests__/accountDeletion.test.ts --runInBand`

Expected: FAIL because `../accountDeletion` does not exist.

- [ ] **Step 3: Implement the focused service**

Implement a callable factory and GoFit storage cleanup:

```ts
function getDeleteAccountCallable() {
  return httpsCallable<void, { ok: true }>(getFunctions(app, firestoreRegion), 'deleteAccount');
}

async function clearGoFitLocalData(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const goFitKeys = keys.filter((key) => key.startsWith('gofit:'));
  if (goFitKeys.length) await AsyncStorage.multiRemove(goFitKeys);
}

export async function deleteAccount(): Promise<void> {
  await getDeleteAccountCallable()();

  await Promise.allSettled([
    cancelWaterRemindersAsync(),
    cancelWeightReminderAsync(),
    clearGoFitLocalData(),
    clearLocalSessionId(),
  ]);
  await signOut(auth);
}
```

- [ ] **Step 4: Run the mobile service test and verify GREEN**

Run: `npx jest --runTestsByPath src/services/__tests__/accountDeletion.test.ts --runInBand`

Expected: all mobile account deletion service tests pass.

- [ ] **Step 5: Commit the mobile service slice**

```powershell
git add src/services/accountDeletion.ts src/services/__tests__/accountDeletion.test.ts
git commit -m "feat: add mobile account deletion service"
```

### Task 4: Localized More-screen confirmation flow

**Files:**

- Modify: `src/i18n/en.json`
- Modify: `src/i18n/ru.json`
- Modify: `src/i18n/he.json`
- Modify: `src/screens/more/MoreScreen.tsx`
- Modify: `src/screens/more/__tests__/MoreScreen.test.tsx`

- [ ] **Step 1: Write failing More screen tests**

Mock `deleteAccount`, spy on `Alert.alert`, and add tests proving:

```ts
fireEvent.press(screen.getByText('Delete account'));
expect(Alert.alert).toHaveBeenCalledWith(
  'Delete account?',
  expect.stringContaining('permanently'),
  expect.arrayContaining([
    expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
    expect.objectContaining({ text: 'Delete account', style: 'destructive' }),
  ]),
);
```

Invoke the cancel action and confirm the service is untouched. Invoke the destructive action and confirm the service runs once. Use a deferred promise to confirm pressing the disabled row while deletion is pending does not create a second alert/request. Reject the service and confirm the localized failure alert appears. Serialize the rendered tree and assert `Delete account` occurs after `Sign out all devices`.

- [ ] **Step 2: Run the More screen test and verify RED**

Run: `npx jest --runTestsByPath src/screens/more/__tests__/MoreScreen.test.tsx --runInBand`

Expected: FAIL because the row and translations do not exist.

- [ ] **Step 3: Add localized strings**

Add these English keys under `more` and equivalent natural Russian/Hebrew translations:

```json
"deleteAccount": "Delete account",
"deleteAccountTitle": "Delete account?",
"deleteAccountWarning": "This permanently deletes your account and completely erases your GoFit data. This cannot be undone. Active App Store or Google Play subscriptions must be canceled separately.",
"deleteAccountError": "We couldn't delete your account. Please try again."
```

- [ ] **Step 4: Add confirmation and in-flight handling to MoreScreen**

Import the service, add `isDeletingAccount` state, and implement:

```tsx
const handleDeleteAccount = () => {
  if (isDeletingAccount) return;
  Alert.alert(t('more.deleteAccountTitle'), t('more.deleteAccountWarning'), [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t('more.deleteAccount'),
      style: 'destructive',
      onPress: () => {
        setIsDeletingAccount(true);
        void deleteAccount().catch(() => {
          setIsDeletingAccount(false);
          Alert.alert(t('more.deleteAccountError'));
        });
      },
    },
  ]);
};
```

Make `Sign out all devices` no longer `isLast`, then append a final destructive `MoreRow` with `disabled={isDeletingAccount}`, `isLast`, and `onPress={handleDeleteAccount}`.

- [ ] **Step 5: Run More screen and mobile service tests**

Run: `npx jest --runTestsByPath src/services/__tests__/accountDeletion.test.ts src/screens/more/__tests__/MoreScreen.test.tsx --runInBand`

Expected: both suites pass.

- [ ] **Step 6: Validate translation JSON**

Run:

```powershell
Get-Content -Raw src/i18n/en.json | ConvertFrom-Json | Out-Null
Get-Content -Raw src/i18n/ru.json | ConvertFrom-Json | Out-Null
Get-Content -Raw src/i18n/he.json | ConvertFrom-Json | Out-Null
```

Expected: exit code 0 with no parser errors.

- [ ] **Step 7: Commit the UI slice**

```powershell
git add src/i18n/en.json src/i18n/ru.json src/i18n/he.json src/screens/more/MoreScreen.tsx src/screens/more/__tests__/MoreScreen.test.tsx
git commit -m "feat: add account deletion to More"
```

### Task 5: Durable project memory and final verification

**Files:**

- Modify: `D:/Programs/Obsidian/Vaults/GoFit vault/wiki/concepts/gofit-firebase-backend.md`
- Modify: `D:/Programs/Obsidian/Vaults/GoFit vault/wiki/index.md`
- Modify: `D:/Programs/Obsidian/Vaults/GoFit vault/wiki/log.md`

- [ ] **Step 1: Update GoFit project memory**

Document the callable name, App Check/auth requirements, recursive user-tree cleanup, legacy entitlement cleanup, Auth-last ordering, local reminder/cache cleanup, and the targeted verification commands. Ensure `wiki/index.md` still routes account cleanup to the Firebase backend page and append a dated entry to `wiki/log.md`. Do not include UIDs, secrets, Firebase config values, subscription tokens, or personal data.

- [ ] **Step 2: Run all targeted account-deletion tests**

Run:

```powershell
node --test functions/src/__tests__/*.test.js
npx jest --runTestsByPath src/services/__tests__/accountDeletion.test.ts src/screens/more/__tests__/MoreScreen.test.tsx --runInBand
```

Expected: every Functions and mobile account-deletion test passes.

- [ ] **Step 3: Run TypeScript verification**

Run: `npx tsc --noEmit`

Expected: exit code 0 with no TypeScript errors.

- [ ] **Step 4: Review requirements and workspace safety**

Run:

```powershell
git diff --check
git status --short
git diff --name-only HEAD~4..HEAD
```

Confirm every approved design requirement has coverage, no unrelated pre-existing Android/config files were staged or modified by this feature, and no sensitive/generated artifacts are included.

- [ ] **Step 5: Commit the wiki memory update if the vault is versioned**

If the vault has its own Git repository, stage only the three wiki Markdown files and commit them there with `docs: record account deletion architecture`. If it is not versioned, leave the direct Markdown updates in place and report that fact.
