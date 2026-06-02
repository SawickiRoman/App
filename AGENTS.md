# Repository Instructions

Work carefully, don't rush changes. Always search for the cleanest and best solution. Evaluate different solutions instead of picking the first that comes to mind. Ensure a clean architecture and codebase; don't shy away from big refactors if they make sense.

## Reminder Reliability

Water reminders use `expo-notifications`. Do not migrate them to Notifee or another scheduler unless the user explicitly asks for that architecture change.

Android water reminders must go through the reliability guard before scheduling:

- Use `src/services/reminderReliability.ts` for notification permission, exact alarm availability, and battery optimization state.
- `src/services/notifications.ts` must check scheduling readiness before canceling existing water reminders.
- Missing exact-alarm access is a blocking condition. Keep existing reminders untouched and show the user an action to open Android alarm settings.
- Battery optimization is a warning, not a blocker. Schedule reminders, then show a battery settings action because some OEMs may still delay delivery.
- Keep the Android native bridge registered through `GoFitReminderReliabilityModule` and `GoFitReminderReliabilityPackage`.
- Keep Expo's built-in notification boot receiver as the reboot strategy unless manual device testing proves it is insufficient.

When changing reminder behavior, update or add tests for:

- `src/services/__tests__/reminderReliability.test.ts`
- `src/services/__tests__/notifications.test.ts`
- `src/screens/more/__tests__/ReminderSettingsScreen.test.tsx`

Before claiming reminder work is complete, run:

```powershell
npx tsc --noEmit
npm test -- --runTestsByPath src\services\__tests__\reminderReliability.test.ts src\services\__tests__\notifications.test.ts src\screens\more\__tests__\ReminderSettingsScreen.test.tsx
$env:JAVA_HOME='C:\Program Files\Android\openjdk\jdk-21.0.8'; $env:Path="$env:JAVA_HOME\bin;$env:Path"; .\gradlew.bat --no-daemon :app:unitTestClasses
```

The broad `npm test` command currently picks up incompatible Functions, Vitest, and Playwright tests. Do not treat that broad command as the reminder reliability acceptance check until the test runner configuration is fixed.

## GitHub Data Safety

Before committing or pushing, check that secrets, local machine state, generated artifacts, and build outputs are not staged.

Never commit:

- `.env`, `*.env`, or `*.env.*`
- `google-services.json` or `GoogleService-Info.plist`
- Firebase App Check debug tokens, API provider secrets, service account JSON files, or private Firebase credentials
- Sentry auth config such as `sentry.properties` or `SENTRY_AUTH_TOKEN`
- Android signing material such as `*.jks`, `*.keystore`, and `keystores/`
- `local.properties`
- APK/AAB outputs such as `*.apk`, `*.aab`, and `android/app/release/`
- Logs, temporary dumps, screenshots, and local verification artifacts such as `*.log`, `.tmp-*`, `session*.png`, `test-results/`, and `dist-e2e/`
- Dependency and tool caches such as `node_modules/`, `.gradle/`, `.expo/`, `.android-home/`, and `.codex-gradle-home*/`

Use environment variables, CI secrets, Firebase/Expo/EAS secret storage, or local ignored files for sensitive values. If a secret was ever committed, remove it from Git history and rotate it; adding it to `.gitignore` afterward is not enough.

Recommended pre-push checks:

```powershell
git status --short
git ls-files | Select-String -Pattern '\.env|google-services\.json|GoogleService-Info\.plist|\.jks|\.keystore|sentry\.properties|local\.properties|\.apk|\.aab|android/app/release/'
```
