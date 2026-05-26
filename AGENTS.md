# Repository Instructions

Work carefully, don't rush changes. Always search for the cleanest and best solution. Evaluate different solutions instead of picking the first that comes to mind. Ensure a clean architecture and codebase; don't shy away from big refactors if they make sense.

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
