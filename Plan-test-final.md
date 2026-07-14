# Plan-test-final

Цель: разбить финальную проверку GoFit на независимые автоматические части, которые можно запускать по одной. Чекбокс рядом с частью заполняется только после того, как все команды этой части завершились с кодом `0`.

Общие правила выполнения:

- Рабочая папка для всех команд: `D:\GoFit\Project`.
- Оболочка: PowerShell.
- Каждая часть ниже проверяется программно и не требует ручного тестирования интерфейса, устройства или визуального осмотра.
- Если часть провалилась, чекбокс остается пустым до исправления причины и повторного успешного запуска этой же части.
- Для reminder-проверок не использовать широкий `npm test` без `--runTestsByPath`, потому что в проекте есть несовместимые наборы тестов.

## Независимые части проверки

- [x] **Часть 1. TypeScript-проверка всего приложения**

  Назначение: поймать ошибки типов и сломанные контракты между модулями до запуска более узких тестов.

  ```powershell
  npx tsc --noEmit
  ```

  Критерий прохождения: команда завершается с кодом `0`.

- [x] **Часть 2. Speech food parser**

  Назначение: проверить строгую очистку food-query, граммовки, unsupported spoken counts, connector words вроде `of`, и поведение ambiguous unquantified phrases.

  ```powershell
  npx jest --runTestsByPath src\services\__tests__\foodSpeechParser.test.ts --runInBand
  ```

  Критерий прохождения: Jest завершился с кодом `0`, файл `foodSpeechParser.test.ts` прошел полностью.

- [x] **Часть 3. Speech food search resolver**

  Назначение: проверить, что очищенные запросы корректно проходят через local, curated и Open Food Facts поиск, включая запросы вроде `one Big Mac`, где Open Food Facts должен получать очищенный food query.

  ```powershell
  npx jest --runTestsByPath src\services\__tests__\foodSpeechSearch.test.ts --runInBand
  ```

  Критерий прохождения: Jest завершился с кодом `0`, файл `foodSpeechSearch.test.ts` прошел полностью.

- [x] **Часть 4. Speech food review screen**

  Назначение: проверить экран ревью speech food search, включая локализованный accessibility label `meal.speechTranscriptAccessibilityLabel` без английского или ошибочного fallback-текста в русской и ивритской локалях.

  ```powershell
  npx jest --runTestsByPath src\screens\meal\__tests__\SpeechFoodSearchScreen.test.tsx --runInBand
  ```

  Критерий прохождения: Jest завершился с кодом `0`, файл `SpeechFoodSearchScreen.test.tsx` прошел полностью.

- [x] **Часть 5. Полный автоматический gate для speech food search**

  Назначение: единым запуском подтвердить, что parser, resolver и review screen совместимы после изменений speech search.

  ```powershell
  npx tsc --noEmit
  npx jest --runTestsByPath src\services\__tests__\foodSpeechParser.test.ts src\services\__tests__\foodSpeechSearch.test.ts src\screens\meal\__tests__\SpeechFoodSearchScreen.test.tsx --runInBand
  ```

  Критерий прохождения: обе команды завершаются с кодом `0`.

- [x] **Часть 6. Reminder reliability service**

  Назначение: проверить guard для notification permission, exact alarm availability и battery optimization state.

  ```powershell
  npm test -- --runTestsByPath src\services\__tests__\reminderReliability.test.ts
  ```

  Критерий прохождения: Jest завершился с кодом `0`, файл `reminderReliability.test.ts` прошел полностью.

- [x] **Часть 7. Water reminder scheduling service**

  Назначение: проверить, что `notifications.ts` использует readiness-check до отмены существующих water reminders, exact-alarm отказ остается блокером, а battery optimization остается предупреждением.

  ```powershell
  npm test -- --runTestsByPath src\services\__tests__\notifications.test.ts
  ```

  Критерий прохождения: Jest завершился с кодом `0`, файл `notifications.test.ts` прошел полностью.

- [x] **Часть 8. Reminder settings screen**

  Назначение: проверить UI-логику reminder settings screen программными тестами: показ blocking action для exact alarm settings и warning/action для battery settings.

  ```powershell
  npm test -- --runTestsByPath src\screens\more\__tests__\ReminderSettingsScreen.test.tsx
  ```

  Критерий прохождения: Jest завершился с кодом `0`, файл `ReminderSettingsScreen.test.tsx` прошел полностью.

- [x] **Часть 9. Полный автоматический gate для reminder reliability**

  Назначение: единым запуском подтвердить совместимость reminder reliability service, notification scheduling и settings screen после изменений reminder-поведения.

  ```powershell
  npx tsc --noEmit
  npm test -- --runTestsByPath src\services\__tests__\reminderReliability.test.ts src\services\__tests__\notifications.test.ts src\screens\more\__tests__\ReminderSettingsScreen.test.tsx
  ```

  Критерий прохождения: обе команды завершаются с кодом `0`.

- [x] **Часть 10. Android native reminder bridge compile check**

  Назначение: проверить, что Android native bridge для reminder reliability остается зарегистрированным и компилируемым.

  ```powershell
  $env:JAVA_HOME='C:\Program Files\Android\openjdk\jdk-21.0.8'
  $env:Path="$env:JAVA_HOME\bin;$env:Path"
  .\gradlew.bat --no-daemon :app:unitTestClasses
  ```

  Критерий прохождения: Gradle завершается с кодом `0`.

- [x] **Часть 11. Проверка staged-файлов перед commit/push**

  Назначение: программно остановить commit/push, если в индекс попали secrets, local machine state, generated artifacts или build outputs.

  ```powershell
  $patterns = @(
    '(^|/)\.env$',
    '(^|/)[^/]*\.env(\..*)?$',
    '(^|/)google-services\.json$',
    '(^|/)GoogleService-Info\.plist$',
    '(^|/)sentry\.properties$',
    '(^|/)local\.properties$',
    '\.jks$',
    '\.keystore$',
    '(^|/)keystores/',
    '\.apk$',
    '\.aab$',
    '(^|/)android/app/release/',
    '\.log$',
    '(^|/)\.tmp-',
    '(^|/)session.*\.png$',
    '(^|/)test-results/',
    '(^|/)dist-e2e/',
    '(^|/)node_modules/',
    '(^|/)\.gradle/',
    '(^|/)\.expo/',
    '(^|/)\.android-home/',
    '(^|/)\.codex-gradle-home'
  )
  $staged = git diff --cached --name-only --diff-filter=ACMR
  $matches = foreach ($file in $staged) {
    $normalized = $file -replace '\\','/'
    foreach ($pattern in $patterns) {
      if ($normalized -match $pattern) { $file; break }
    }
  }
  if ($matches) {
    $matches | Sort-Object -Unique
    throw 'Forbidden staged files detected.'
  }
  ```

  Критерий прохождения: команда ничего не выводит и завершается с кодом `0`.

- [x] **Часть 12. Проверка tracked sensitive/generated файлов**

  Назначение: программно обнаружить уже отслеживаемые Git файлы, которые совпадают с запрещенными sensitive/generated паттернами.

  ```powershell
  $pattern = '\.env|google-services\.json|GoogleService-Info\.plist|\.jks|\.keystore|sentry\.properties|local\.properties|\.apk|\.aab|android/app/release/'
  $matches = git ls-files | ForEach-Object { $_ -replace '\\','/' } | Select-String -Pattern $pattern
  if ($matches) {
    $matches
    throw 'Forbidden tracked files detected.'
  }
  ```

  Критерий прохождения: команда ничего не выводит и завершается с кодом `0`.

## Финальный статус

- [x] **Финальная проверка считается пройденной**

  Условие: все независимые части, относящиеся к затронутой области, отмечены как пройденные. Для изменений speech search обязательны части 1-5 и 11-12. Для изменений reminder reliability обязательны части 1 и 6-12. Для изменений, которые затрагивают обе области, обязательны части 1-12.
