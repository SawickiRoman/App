# TypeScript, App Integration Test, and Account Action Roles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the TypeScript gate, make `App.integration.test.tsx` finish deterministically, and reserve destructive styling for irreversible account deletion only.

**Architecture:** Treat the three failures as independent workstreams and fix each at its source. Preserve the current Daily Menu registration lifecycle, diagnose the integration hang before changing application behavior, and derive account-action presentation from the action type instead of applying one global destructive role.

**Tech Stack:** React Native, Expo SDK 54, TypeScript, Jest/`jest-expo`, React Native Testing Library, Zustand, React Navigation.

---

## Current evidence and constraints

- `npx tsc --noEmit --pretty false` reliably reports only `TS2322` at `src/screens/dailyMenu/DailyMenuScreen.tsx:446`: `registeringMeal` is still typed as `DailyMenuMeal | null` inside the nested settlement callback.
- `npx jest --listTests --runTestsByPath __tests__\App.integration.test.tsx` completes, but even one selected test does not produce a result before a 49-second executor timeout. The failure is therefore after discovery, during module evaluation, render/test execution, or teardown.
- `npx expo install --check` reports an incompatible test toolchain: Expo SDK 54 expects Jest `~29.7.0`, `jest-expo ~54.0.17`, `@types/jest 29.5.14`, and `babel-preset-expo ~54.0.10`; the workspace currently has Jest 30, `jest-expo` 55, Jest 30 types, and Babel preset 55. This is a hypothesis to prove in isolation, not a reason to rewrite the integration test blindly.
- `MoreScreen` currently marks both the rows and every confirmation primary action destructive. Only account deletion is irreversible; logout and revoking sessions should use normal primary styling.
- The worktree already contains uncommitted changes in every target file. Do not replace files wholesale or discard those changes; inspect the live diff before every edit.

## File map

- Modify `src/screens/dailyMenu/DailyMenuScreen.tsx`: keep a non-null registration snapshot across the async operation.
- Test `src/screens/dailyMenu/__tests__/DailyMenuScreen.test.tsx`: preserve the pending registration and deferred outcome behavior.
- Diagnose and modify `__tests__/App.integration.test.tsx`: isolate the exact phase of the hang and retain only durable cleanup/assertion improvements.
- Potentially modify `package.json` and `package-lock.json`: align only the Jest/Expo test-toolchain packages if the isolated comparison proves the mismatch causes the hang.
- Modify `src/screens/more/MoreScreen.tsx`: derive row and confirmation roles from the selected account action.
- Modify `src/screens/more/__tests__/MoreScreen.test.tsx`: assert normal logout/session-revocation presentation and destructive deletion presentation.
- Verify `src/components/AppConfirmDialog.tsx` and `src/components/__tests__/AppConfirmDialog.test.tsx`; change them only if the screen test cannot observe the public role contract without implementation-detail assertions.
- Update `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\concepts\gofit-testing-verification.md`, `wiki\index.md`, and `wiki\log.md` only with a confirmed durable cause and final acceptance command.

### Task 1: Establish a protected baseline

- [ ] **Step 1: Record the current overlapping changes**

Run:

```powershell
git status --short
git diff -- src/screens/dailyMenu/DailyMenuScreen.tsx src/screens/dailyMenu/__tests__/DailyMenuScreen.test.tsx __tests__/App.integration.test.tsx src/screens/more/MoreScreen.tsx src/screens/more/__tests__/MoreScreen.test.tsx package.json package-lock.json
```

Expected: the existing user changes are visible and no target file is treated as a clean baseline.

- [ ] **Step 2: Reproduce the three baselines independently**

Run:

```powershell
npx tsc --noEmit --pretty false
npx jest --listTests --runTestsByPath __tests__\App.integration.test.tsx
npx jest --runTestsByPath src\screens\more\__tests__\MoreScreen.test.tsx --runInBand
npx expo install --check
```

Expected: TypeScript reports `TS2322`; Jest discovers the integration suite; the More suite establishes its pre-fix state; Expo reports the incompatible Jest/Expo versions. Do not run the broad `npm test` command.

### Task 2: Fix the nullable Daily Menu registration snapshot

- [ ] **Step 1: Strengthen the existing registration regression test**

In `src/screens/dailyMenu/__tests__/DailyMenuScreen.test.tsx`, make the registration service pending, close or blur the initiating UI if the existing scenario supports it, then resolve it and assert that the original meal is used and that the operation settles once:

```tsx
const registration = createDeferred<void>();
(addMealToDay as jest.Mock).mockReturnValueOnce(registration.promise);

fireEvent.press(screen.getAllByText('Register').at(0)!);
fireEvent.press(screen.getByText('Add meal'));

expect(addMealToDay).toHaveBeenCalledTimes(1);

await act(async () => {
  registration.resolve();
  await registration.promise;
});

expect(addMealToDay).toHaveBeenCalledWith(
  expect.objectContaining({ productId: 'daily-menu-oatmeal-with-milk' }),
);
```

Use the test file's existing `createDeferred` helper and localized labels rather than introducing another async helper.

- [ ] **Step 2: Run the targeted test before the type fix**

Run:

```powershell
npx jest --runTestsByPath src\screens\dailyMenu\__tests__\DailyMenuScreen.test.tsx --runInBand
```

Expected: the behavioral test passes or exposes a real lifecycle defect independently of the compiler failure. The compiler remains red.

- [ ] **Step 3: Carry the validated value into the settlement function explicitly**

In `src/screens/dailyMenu/DailyMenuScreen.tsx`, pass the non-null snapshot as a required parameter instead of asking TypeScript to retain control-flow narrowing inside a deferred nested closure:

```tsx
const registeringMeal = registerMeal;
const uid = user?.uid;
const grams = Number(portionText);
if (!registeringMeal || !uid || !Number.isFinite(grams) || grams <= 0) {
  Alert.alert(t('dailyMenu.invalidPortion'));
  return;
}

// ...perform addMealToDay with registeringMeal...
settleRegistration(registeringMeal, 'success');

function settleRegistration(
  settledMeal: DailyMenuMeal,
  status: DeferredRegistrationOutcome['status'],
) {
  if (registrationSubmissionRef.current !== submission || !isScreenActiveRef.current) return;

  registrationInFlightRef.current = false;
  deferredRegistrationOutcomeRef.current = {
    meal: settledMeal,
    status,
    submission,
  };
  flushDeferredRegistrationOutcome();
}
```

Apply the same call shape in the `catch` branch. Do not use `registeringMeal!`, widen `DeferredRegistrationOutcome.meal`, or silently return from the settlement function; those options hide the invariant instead of expressing it.

- [ ] **Step 4: Verify Daily Menu in isolation**

Run:

```powershell
npx tsc --noEmit --pretty false
npx jest --runTestsByPath src\services\__tests__\dailyMenu.test.ts src\services\__tests__\dailyMenuCatalog.test.ts src\screens\dailyMenu\__tests__\DailyMenuScreen.test.tsx --runInBand
```

Expected: TypeScript exits 0 and all targeted Daily Menu suites pass.

### Task 3: Locate the integration-test hang before changing dependencies or app behavior

- [ ] **Step 1: Add temporary phase probes around the first render**

Temporarily add a gated helper in `__tests__/App.integration.test.tsx`:

```tsx
function traceIntegrationPhase(phase: string): void {
  if (process.env.GOFIT_INTEGRATION_TRACE === '1') {
    process.stderr.write(`[App.integration] ${phase}\n`);
  }
}

function renderApp() {
  traceIntegrationPhase('before require App');
  const AppComponent = require('../App').default as React.ComponentType;
  traceIntegrationPhase('after require App');
  const screen = render(<AppComponent />);
  traceIntegrationPhase('after render App');
  return screen;
}
```

Add matching `beforeEach complete`, `test assertion complete`, and `afterEach complete` probes. These probes are diagnostic only and must be removed after the cause is confirmed.

- [ ] **Step 2: Run the smallest case with a bounded timeout**

Run:

```powershell
$env:GOFIT_INTEGRATION_TRACE='1'
npx jest --runTestsByPath __tests__\App.integration.test.tsx --runInBand --testNamePattern "routes email sign up" --testTimeout 10000 --detectOpenHandles
Remove-Item Env:GOFIT_INTEGRATION_TRACE
```

Expected interpretation:

- no `after require App`: module evaluation is hanging;
- `after require App` but no `after render App`: synchronous render/effect work is looping;
- assertion completes but teardown does not: an open handle or cleanup path is responsible;
- a normal timeout failure with a rendered tree: the awaited route expectation is wrong, not the runner.

- [ ] **Step 3: Bisect at architectural boundaries**

Use one temporary mock at a time before `require('../App')`, rerunning the same single test after each change:

```tsx
jest.mock('../src/features/productWalkthrough/ProductWalkthroughOverlay', () => ({
  ProductWalkthroughOverlay: () => null,
}));
```

Then test the subscription provider/gate boundary, `RootNavigator`, and finally its `AuthStack`, `OnboardingStack`, and `AppTabs` children. Remove a mock before testing the next boundary. The first mock that changes a hang into a normal failure/pass identifies the subsystem; continue the bisection inside that subsystem until one module or effect remains.

- [ ] **Step 4: Prove or reject the Jest/Expo compatibility hypothesis in isolation**

Do not immediately rewrite the lockfile. In a disposable copy or isolated worktree containing the same source changes, install only the Expo-54-compatible test packages reported by `expo install --check`:

```powershell
npm install --save-dev jest@~29.7.0 jest-expo@~54.0.17 @types/jest@29.5.14 babel-preset-expo@~54.0.10 eslint-config-expo@~10.0.0
npx jest --runTestsByPath __tests__\App.integration.test.tsx --runInBand --testNamePattern "routes email sign up" --detectOpenHandles
```

Expected: compare the same test and source under only one changed variable—the test toolchain. If it still hangs, discard this hypothesis and keep the production workspace dependencies unchanged. If it completes, repeat twice, then update `package.json` and `package-lock.json` in the real workspace with exactly those dev-dependency versions.

- [ ] **Step 5: Implement only the confirmed root-cause fix**

Use the evidence from Steps 2–4:

- for a module/effect loop, add a focused regression test for the triggering state transition and stabilize that effect's dependencies or state update;
- for missing teardown, retain an explicit `afterEach` cleanup for the identified subscription/timer and assert its unsubscribe/remove callback;
- for the compatibility mismatch, commit only the Expo-54 Jest toolchain alignment and leave unrelated runtime dependency updates out of this fix.

Do not add `--forceExit`, increase Jest timeouts, delete navigation assertions, or replace real application routing with permanent mocks; those suppress the symptom and weaken the integration suite.

- [ ] **Step 6: Verify deterministic completion**

Run each command twice:

```powershell
npx jest --runTestsByPath __tests__\App.integration.test.tsx --runInBand --detectOpenHandles
npx jest --runTestsByPath __tests__\App.integration.test.tsx --runInBand --detectOpenHandles
```

Expected: both runs print the test results, exit 0, and report no remaining open handles. Remove every temporary phase probe and bisection mock, then run the suite once more.

### Task 4: Reserve destructive presentation for account deletion

- [ ] **Step 1: Add failing presentation tests for all three actions**

In `src/screens/more/__tests__/MoreScreen.test.tsx`, cover the row and confirmation button for logout, all-device sign-out, and deletion. Assert colors through public rendered output:

```tsx
expect(screen.getByText('Log Out')).toHaveStyle({ color: colors.light.textPrimary });
expect(screen.getByText('Sign out all devices')).toHaveStyle({ color: colors.light.textPrimary });
expect(screen.getByText('Delete account')).toHaveStyle({ color: colors.light.error });
```

After opening each confirmation, assert the confirm button's background is `colors.light.primary` for logout and all-device sign-out, and `colors.light.error` for deletion. Scope duplicate labels with `within(dialogCard)` as the file already does.

- [ ] **Step 2: Run the More test and confirm the new assertions fail for the right reason**

Run:

```powershell
npx jest --runTestsByPath src\screens\more\__tests__\MoreScreen.test.tsx --runInBand
```

Expected: logout and all-device sign-out assertions fail because their rows/dialog actions currently use the error color; deletion assertions pass.

- [ ] **Step 3: Derive presentation from the selected action**

In `src/screens/more/MoreScreen.tsx`, remove `destructive` from the first two rows and retain it only for account deletion:

```tsx
<MoreRow title={t('more.logout')} onPress={handleLogout} />
<MoreRow title={t('more.signOutAllDevices')} onPress={handleSignOutAllDevices} />
<MoreRow
  title={t('more.deleteAccount')}
  destructive
  disabled={isDeletingAccount}
  isLast
  onPress={handleDeleteAccount}
/>
```

Make the confirmation role action-specific:

```tsx
primaryAction={{
  label: confirmationCopy.label,
  onPress: confirmAccountAction,
  role: presentedAccountConfirmation === 'deleteAccount' ? 'destructive' : 'primary',
}}
```

Do not change the actual logout/session-revocation behavior or the account-deletion warning flow.

- [ ] **Step 4: Verify account actions and the shared dialog**

Run:

```powershell
npx jest --runTestsByPath src\components\__tests__\AppConfirmDialog.test.tsx src\screens\more\__tests__\MoreScreen.test.tsx --runInBand
```

Expected: both suites pass; only delete-account surfaces use the error/destructive treatment.

### Task 5: Final verification and durable memory

- [ ] **Step 1: Run the combined acceptance gate**

Run:

```powershell
npx tsc --noEmit
npx jest --runTestsByPath __tests__\App.integration.test.tsx src\services\__tests__\dailyMenu.test.ts src\services\__tests__\dailyMenuCatalog.test.ts src\screens\dailyMenu\__tests__\DailyMenuScreen.test.tsx src\components\__tests__\AppConfirmDialog.test.tsx src\screens\more\__tests__\MoreScreen.test.tsx --runInBand --detectOpenHandles
```

Expected: TypeScript exits 0; every named suite prints results and passes; Jest exits without open-handle warnings.

- [ ] **Step 2: Review the final diff for scope and safety**

Run:

```powershell
git diff --check
git status --short
git diff -- src/screens/dailyMenu/DailyMenuScreen.tsx src/screens/dailyMenu/__tests__/DailyMenuScreen.test.tsx __tests__/App.integration.test.tsx src/screens/more/MoreScreen.tsx src/screens/more/__tests__/MoreScreen.test.tsx package.json package-lock.json
```

Expected: no whitespace errors, no diagnostic probes/permanent bisection mocks, no `--forceExit`, and no unrelated user changes removed.

- [ ] **Step 3: Update project memory with confirmed facts only**

If the integration root cause is durable, update the testing wiki page with the confirmed cause and stable command, link it from `wiki\index.md` if needed, and append a dated entry to `wiki\log.md`. Do not record an unproven hypothesis or any environment secrets.

- [ ] **Step 4: Commit in independent units only if requested**

Suggested commits after all checks pass:

```powershell
git add src/screens/dailyMenu/DailyMenuScreen.tsx src/screens/dailyMenu/__tests__/DailyMenuScreen.test.tsx
git commit -m "fix: preserve daily menu registration meal"

git add __tests__/App.integration.test.tsx package.json package-lock.json
git commit -m "test: make app integration suite deterministic"

git add src/screens/more/MoreScreen.tsx src/screens/more/__tests__/MoreScreen.test.tsx
git commit -m "fix: reserve destructive styling for account deletion"
```

Stage `package.json` and `package-lock.json` only if the compatibility experiment proved they are part of the root-cause fix. Before each commit, re-check staged files because the worktree contains unrelated existing changes.
