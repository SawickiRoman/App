# Repository Instructions

Work carefully and do not rush changes. Search for the cleanest solution and evaluate alternatives before implementing. Maintain a clean architecture and codebase. Make larger refactors when they are justified.

For git push requests, do not run tests, linting, builds, or other validation commands unless the user explicitly asks for them.

## Speech Food Search

Speech food search uses `src/services/foodSpeechParser.ts` to turn transcripts into food queries and gram amounts, then `src/services/foodSpeechSearch.ts` to resolve those queries against local, curated, and Open Food Facts results.

Keep the speech parser strict about the food name:

- Quantity words and units must not leak into `ParsedFoodSpeechItem.query`.
- Connector words after an amount, especially English `of`, must be removed. For example, `100g of Chicken` should parse as query `Chicken`, grams `100`.
- Spoken unsupported counts, such as `one Big Mac`, should be removed from the query and keep the existing default `100 g` behavior with an `unsupported_count` warning. Do not add serving-size logging unless the user explicitly asks for that architecture change.
- Ambiguous unquantified phrases, such as `chicken and rice`, should remain one item with the `missing_quantity` warning unless a quantity before the next item makes the split unambiguous.

Open Food Facts lookup must still run for cleaned non-branded product queries. For example, `one Big Mac` should search Open Food Facts with `big Mac`, not `one Big Mac`.

Keep the speech transcript input accessibility label localized through `meal.speechTranscriptAccessibilityLabel`; do not let English or misspelled fallback text appear in Russian/Hebrew accessibility labels.

When changing speech search parsing, matching, or the speech review screen, update or add tests for:

- `src/services/__tests__/foodSpeechParser.test.ts`
- `src/services/__tests__/foodSpeechSearch.test.ts`
- `src/screens/meal/__tests__/SpeechFoodSearchScreen.test.tsx`

Before claiming speech search work is complete, run:

```powershell
npx tsc --noEmit
npx jest --runTestsByPath src\services\__tests__\foodSpeechParser.test.ts src\services\__tests__\foodSpeechSearch.test.ts src\screens\meal\__tests__\SpeechFoodSearchScreen.test.tsx --runInBand
```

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
## Codex Project Memory

For substantial GoFit work, use the Obsidian LLM Wiki as project memory before editing code. Obsidian is the human-facing browser; Codex should read the markdown files directly and does not need to open the Obsidian app unless the user explicitly asks.

Start with:

```text
D:\Programs\Obsidian\Vaults\GoFit vault\wiki\syntheses\gofit-codex-quickstart.md
```

Then follow the linked wiki pages for the touched area, especially architecture, navigation, Firebase backend, testing, reminder reliability, speech food search, and sensitive-artifact guidance. The wiki is an orientation and memory layer; the live source code in `D:\GoFit\Project` remains the source of truth, so inspect the relevant source files before changing behavior.

When you discover durable project knowledge during GoFit work, update the appropriate wiki page in `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\`, then update `wiki\index.md` and append an entry to `wiki\log.md`. Do not copy secrets, Firebase mobile config contents, service account JSON, APKs, or generated release artifacts into the wiki.

