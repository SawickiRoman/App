# GlitchTip Migration Design

## Goal

Replace GoFit's Sentry-facing error-reporting integration with hosted GlitchTip while retaining the Sentry-compatible React Native SDK as the transport required for JavaScript errors, unhandled promise rejections, and native crashes.

## Scope

- Use hosted GlitchTip at `https://app.glitchtip.com`.
- Collect errors and crashes only; do not collect performance transactions or sessions.
- Associate reports with the authenticated user's Firebase UID only.
- Upload production source maps and native debug symbols automatically when build credentials are configured.
- Rename GoFit-owned Sentry concepts, files, functions, runtime configuration, and user-facing copy to GlitchTip.
- Keep `@sentry/react-native`, its Expo config plugin, Metro integration, and compatible build tooling as implementation details because GlitchTip's official React Native integration uses that SDK.

## Architecture

The project-owned integration boundary will move from `src/services/sentry.ts` to `src/services/glitchtip.ts`. It will expose `initializeGlitchTip`, `captureAppException`, `syncGlitchTipUser`, and `isGlitchTipEnabled`. Application code will import only this GlitchTip-named boundary; Sentry naming will remain solely in third-party SDK imports and compatible build variables required by the tooling.

`app.config.ts` will read `EXPO_PUBLIC_GLITCHTIP_DSN` and expose it as `extra.glitchTipDsn`. The SDK will initialize only when that value is present. Initialization will explicitly set `enableAutoSessionTracking: false`, `tracesSampleRate: 0`, and `sendDefaultPii: false`. Native frame tracking will remain enabled for crash diagnosis.

The existing Sentry Expo plugin and Metro config will remain because they provide the native integration and source-map metadata expected by the React Native SDK. Android's source-map upload integration will be configured for hosted GlitchTip through compatible `SENTRY_*` build variables, including `SENTRY_URL=https://app.glitchtip.com`. Upload will run only when all required credentials are present; otherwise the build will continue without uploading artifacts.

## Data Flow

1. During startup, GoFit reads `extra.glitchTipDsn` and initializes the compatible SDK once.
2. When authentication state changes, GoFit sets the SDK user to `{ id: firebaseUid }` or clears it on sign-out. Email is never sent.
3. The SDK captures unhandled JavaScript exceptions, unhandled promise rejections, and supported native crashes.
4. `AppErrorBoundary` sends caught React render errors through `captureAppException`, including the React component stack as structured context.
5. Events are sent to the GlitchTip endpoint encoded in the DSN. No performance transactions or session data are generated.
6. Production builds upload source maps and debug symbols to hosted GlitchTip when the EAS build environment contains the required upload credentials.

## Failure Handling

- A missing DSN disables reporting without affecting application startup or error-boundary recovery.
- Capture and user-sync calls made before initialization are safe no-ops.
- Missing upload credentials skip artifact upload and emit a clear build message rather than failing local or credential-free builds.
- Authentication tokens must never be exposed through Expo public configuration, committed files, logs, or the Obsidian wiki.

## User Experience

The English, Russian, and Hebrew error-boundary text will stop naming Sentry. It will state neutrally that the issue has been reported to the developers, while preserving the existing retry behavior and localized accessibility.

## Testing and Verification

Unit tests for `src/services/glitchtip.ts` will cover:

- initialization when a GlitchTip DSN exists;
- no initialization when the DSN is absent;
- errors-only settings (`tracesSampleRate: 0` and `enableAutoSessionTracking: false`);
- PII protection (`sendDefaultPii: false`);
- UID-only user context and clearing on sign-out;
- captured exceptions and React component-stack context;
- safe no-op behavior before initialization.

Targeted Jest tests will verify the service and existing app/error-boundary integration. TypeScript compilation will verify renamed imports and configuration types. Android Gradle configuration will receive a non-uploading configuration check where practical; an authenticated production artifact upload requires the user's GlitchTip and EAS setup.

## Manual Setup

After the code is ready, the user will:

1. Register at `https://app.glitchtip.com`.
2. Create a GlitchTip organization and React Native project.
3. Copy the project's DSN.
4. Create a GlitchTip Auth Token with only the permissions required to upload project artifacts.
5. Add the following values to the EAS production environment:
   - `EXPO_PUBLIC_GLITCHTIP_DSN` — the project DSN;
   - `SENTRY_URL` — `https://app.glitchtip.com`;
   - `SENTRY_AUTH_TOKEN` — the secret GlitchTip Auth Token;
   - `SENTRY_ORG` — the GlitchTip organization slug;
   - `SENTRY_PROJECT` — the GlitchTip project slug.
6. Create a production or preview build with the intended environment.
7. Trigger a controlled test exception and confirm that GlitchTip receives it with a readable stack trace and only the Firebase UID in user context.

The Auth Token must be entered directly into EAS and must not be sent in chat or stored in the repository.

## Compatibility and Existing Work

The migration will preserve unrelated working-tree changes. In particular, the existing `package.json` addition for `seed:daily-menu` must remain intact. No daily-menu files or behavior are in scope.
