# GlitchTip Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Route GoFit error and crash reporting to hosted GlitchTip with UID-only user context and automatic production artifact upload.

**Architecture:** Keep `@sentry/react-native` as GlitchTip's supported React Native transport, but isolate it behind a GlitchTip-named service and configuration boundary. Disable sessions and performance collection, preserve native crash support, and direct compatible build upload tooling to hosted GlitchTip through EAS-provided `SENTRY_*` variables.

**Tech Stack:** Expo 54, React Native 0.81, TypeScript, Jest, `@sentry/react-native` 7.2, EAS Build, Android Gradle

---

## File Structure

- Create `src/services/glitchtip.ts`: the only GoFit-owned runtime boundary around the compatible SDK.
- Create `src/services/__tests__/glitchtip.test.ts`: unit coverage for initialization, capture, and UID-only context.
- Delete `src/services/sentry.ts`: remove the old project-owned Sentry boundary after consumers move.
- Modify `App.tsx`: initialize GlitchTip and synchronize only Firebase UID.
- Modify `src/components/AppErrorBoundary.tsx`: import the GlitchTip reporting boundary.
- Modify `app.config.ts`: expose `EXPO_PUBLIC_GLITCHTIP_DSN` as `extra.glitchTipDsn`.
- Modify `android/app/build.gradle`: require the hosted GlitchTip URL for upload and make build output GlitchTip-specific.
- Modify `src/i18n/en.json`, `src/i18n/ru.json`, and `src/i18n/he.json`: replace Sentry-specific error-boundary copy while preserving unrelated in-progress edits.
- Modify `jest-setup.js`: clarify that the Sentry package mock is the GlitchTip-compatible transport.
- Modify the GoFit Obsidian wiki architecture/testing/index/log pages with durable migration knowledge.

### Task 1: Specify the GlitchTip Runtime Boundary

**Files:**

- Create: `src/services/__tests__/glitchtip.test.ts`
- Create: `src/services/glitchtip.ts`
- Delete: `src/services/sentry.ts`

- [ ] **Step 1: Write the failing service tests**

Create tests that reload the module with and without `Constants.expoConfig.extra.glitchTipDsn`, then assert the desired SDK contract:

```ts
const mockInit = jest.fn();
const mockSetUser = jest.fn();
const mockCaptureException = jest.fn();
const mockSetContext = jest.fn();
const mockWithScope = jest.fn((callback: (scope: { setContext: jest.Mock }) => void) => {
  callback({ setContext: mockSetContext });
});

function loadGlitchTip(dsn?: string) {
  jest.resetModules();
  jest.doMock('expo-constants', () => ({
    __esModule: true,
    default: { expoConfig: { extra: dsn ? { glitchTipDsn: dsn } : {} } },
  }));
  jest.doMock('@sentry/react-native', () => ({
    init: mockInit,
    setUser: mockSetUser,
    captureException: mockCaptureException,
    withScope: mockWithScope,
  }));
  return require('../glitchtip') as typeof import('../glitchtip');
}
```

Cover initialization with `enableAutoSessionTracking: false`, `tracesSampleRate: 0`, `sendDefaultPii: false`, native frame tracking enabled, idempotent initialization, missing-DSN no-op behavior, component-stack capture, UID-only user context, sign-out clearing, and calls made before initialization.

- [ ] **Step 2: Run the test and verify RED**

Run:

```powershell
npx jest --runTestsByPath src\services\__tests__\glitchtip.test.ts --runInBand
```

Expected: FAIL because `src/services/glitchtip.ts` does not exist.

- [ ] **Step 3: Implement the minimal service**

Create `src/services/glitchtip.ts`:

```ts
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra ?? {};
const glitchTipDsn = extra.glitchTipDsn as string | undefined;
let hasInitializedGlitchTip = false;

export function initializeGlitchTip(): void {
  if (hasInitializedGlitchTip || !glitchTipDsn) return;
  Sentry.init({
    dsn: glitchTipDsn,
    enableAutoSessionTracking: false,
    tracesSampleRate: 0,
    enableNativeFramesTracking: true,
    sendDefaultPii: false,
  });
  hasInitializedGlitchTip = true;
}

export function captureAppException(error: unknown, componentStack?: string): void {
  if (!hasInitializedGlitchTip) return;
  Sentry.withScope((scope) => {
    if (componentStack) scope.setContext('react_error_boundary', { componentStack });
    Sentry.captureException(error);
  });
}

export function syncGlitchTipUser(user: { id: string } | null): void {
  if (!hasInitializedGlitchTip) return;
  Sentry.setUser(user ? { id: user.id } : null);
}

export function isGlitchTipEnabled(): boolean {
  return Boolean(glitchTipDsn);
}
```

Remove `src/services/sentry.ts` only after all consumers are moved in Task 2.

- [ ] **Step 4: Run the test and verify GREEN**

Run the Task 1 Jest command again. Expected: PASS.

### Task 2: Move Application Consumers to GlitchTip

**Files:**

- Modify: `App.tsx`
- Modify: `src/components/AppErrorBoundary.tsx`
- Delete: `src/services/sentry.ts`

- [ ] **Step 1: Rename application imports and calls**

In `App.tsx`, import from `./src/services/glitchtip`, call `initializeGlitchTip()` at startup, and synchronize only:

```ts
syncGlitchTipUser(user ? { id: user.uid } : null);
```

In `AppErrorBoundary.tsx`, import `captureAppException` from `../services/glitchtip`.

- [ ] **Step 2: Delete the obsolete Sentry-named service**

Delete `src/services/sentry.ts` and confirm no GoFit-owned import references it:

```powershell
rg -n "services/sentry|initializeSentry|syncSentryUser|isSentryEnabled" App.tsx src
```

Expected: no matches.

- [ ] **Step 3: Run targeted application tests**

Run:

```powershell
npx jest --runTestsByPath src\services\__tests__\glitchtip.test.ts __tests__\App.test.tsx --runInBand
```

Expected: PASS.

### Task 3: Configure Runtime and Artifact Upload

**Files:**

- Modify: `app.config.ts`
- Modify: `android/app/build.gradle`
- Modify: `jest-setup.js`

- [ ] **Step 1: Rename the public DSN configuration**

Replace `extra.sentryDsn` with:

```ts
glitchTipDsn: process.env.EXPO_PUBLIC_GLITCHTIP_DSN,
```

Keep `@sentry/react-native` in `plugins` and the Sentry Metro config because they are GlitchTip's supported React Native transport.

- [ ] **Step 2: Make artifact upload explicitly target GlitchTip**

Change Android readiness to require all compatible variables:

```groovy
def glitchTipAutoUploadDisabled = System.getenv("GLITCHTIP_DISABLE_AUTO_UPLOAD") == "true"
def glitchTipAutoUploadConfigured = ["SENTRY_URL", "SENTRY_AUTH_TOKEN", "SENTRY_ORG", "SENTRY_PROJECT"].every { key ->
    def value = System.getenv(key)
    return value != null && !value.trim().isEmpty()
}
```

Apply `sentry.gradle` only when these values are ready and update the lifecycle message to identify GlitchTip and the required hosted URL. The `SENTRY_*` names remain because the compatible CLI reads them.

- [ ] **Step 3: Keep the Jest SDK mock and document its role**

Add a short comment above `jest.mock('@sentry/react-native', ...)` stating that the package is the GlitchTip-compatible React Native transport. Do not rename the package mock.

- [ ] **Step 4: Verify static configuration**

Run:

```powershell
rg -n "EXPO_PUBLIC_SENTRY_DSN|sentryDsn|SENTRY_DISABLE_AUTO_UPLOAD" app.config.ts android\app\build.gradle
rg -n "EXPO_PUBLIC_GLITCHTIP_DSN|glitchTipDsn|SENTRY_URL|GLITCHTIP_DISABLE_AUTO_UPLOAD" app.config.ts android\app\build.gradle
```

Expected: the first command has no matches; the second identifies the new runtime and build configuration.

### Task 4: Replace User-Facing Vendor Copy

**Files:**

- Modify: `src/i18n/en.json`
- Modify: `src/i18n/ru.json`
- Modify: `src/i18n/he.json`

- [ ] **Step 1: Patch only `errors.boundaryBody` in each locale**

Use these translations:

```json
// English
"boundaryBody": "The app caught the error before it could crash the whole session. Try again; the issue has been reported to the developers."

// Russian
"boundaryBody": "Приложение перехватило ошибку до полного сбоя сессии. Попробуйте снова — отчёт об ошибке отправлен разработчикам."

// Hebrew
"boundaryBody": "האפליקציה תפסה את השגיאה לפני שכל ההפעלה קרסה. נסו שוב; דיווח על השגיאה נשלח למפתחים."
```

Preserve every unrelated existing change in these dirty files.

- [ ] **Step 2: Verify vendor names are gone from runtime copy**

Run:

```powershell
rg -n "Sentry|sentry" App.tsx src app.config.ts --glob '!services/__tests__/glitchtip.test.ts'
```

Expected: only the third-party SDK import in `src/services/glitchtip.ts`, if included by the search scope; no user-facing Sentry text or project-owned Sentry identifiers.

### Task 5: Update Durable Project Memory

**Files:**

- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\concepts\gofit-mobile-app-architecture.md`
- Create: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\concepts\gofit-glitchtip-error-reporting.md`
- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\index.md`
- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\log.md`

- [ ] **Step 1: Record the stable integration boundary**

Document that GoFit uses hosted GlitchTip through `@sentry/react-native`, that project code imports only `src/services/glitchtip.ts`, that reporting is errors-only, and that only Firebase UID is attached.

- [ ] **Step 2: Record runtime and build variables without values**

List `EXPO_PUBLIC_GLITCHTIP_DSN`, `SENTRY_URL`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT`, explicitly warning that Auth Token values never belong in git or the wiki.

- [ ] **Step 3: Update index and append log entry**

Link the new concept page from `wiki/index.md` and append a dated migration entry to `wiki/log.md`.

### Task 6: Final Verification

**Files:**

- Verify all modified project files.

- [ ] **Step 1: Run targeted Jest tests**

```powershell
npx jest --runTestsByPath src\services\__tests__\glitchtip.test.ts __tests__\App.test.tsx --runInBand
```

Expected: PASS.

- [ ] **Step 2: Run TypeScript**

```powershell
npx tsc --noEmit
```

Expected: exit code 0.

- [ ] **Step 3: Run project-wide reference and diff checks**

```powershell
rg -n "EXPO_PUBLIC_SENTRY_DSN|sentryDsn|services/sentry|initializeSentry|syncSentryUser|isSentryEnabled" App.tsx src app.config.ts android\app\build.gradle
git diff --check
git status --short
```

Expected: no obsolete project-owned Sentry references, no whitespace errors, and all unrelated dirty files still present.

- [ ] **Step 4: Review data safety**

```powershell
git diff --name-only
git ls-files | Select-String -Pattern '\.env|google-services\.json|GoogleService-Info\.plist|\.jks|\.keystore|sentry\.properties|local\.properties|\.apk|\.aab|android/app/release/'
```

Expected: no newly tracked secret or generated artifact.

- [ ] **Step 5: Hand off manual GlitchTip/EAS setup**

Give the user the exact hosted GlitchTip project creation, EAS environment variable, production build, controlled test-event, and readable-stack verification steps. Never request or display the Auth Token.
