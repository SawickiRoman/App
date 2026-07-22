# GoFit Fixes Implementation Plan

> **Для агентных исполнителей:** обязательный навык при выполнении — `superpowers:subagent-driven-development` (предпочтительно) или `superpowers:executing-plans`. Прогресс отмечается чекбоксами `- [ ]`. Тесты не запускаются внутри инженерных групп: вся автоматическая и ручная проверка собрана только в финальной группе.

**Цель:** исправить перечисленные проблемы GoFit, распределив простые и сложные задачи между несколькими управляемыми группами агентов, не смешивая независимые области и не создавая конфликтов в общих файлах.

**Архитектура:** план разделён на три инженерные группы, одну группу с обязательным участием владельца проекта и одну финальную группу тестирования. У каждой группы есть ведущий агент: он фиксирует контракт, раздаёт непересекающиеся области файлов, принимает результаты исполнителей и отвечает за целостность интеграции. Общие UI- и food-search-механизмы сначала выделяются в переиспользуемые компоненты/сервисы, после чего экраны переводятся на них.

**Стек:** React Native 0.81, Expo 54, TypeScript, React Navigation 7, Firebase, Jest, React Native Testing Library, Android/EAS.

---

## Правила выполнения и отметки прогресса

- Общий статус группы отмечается только после завершения всех её этапов и ревью ведущего агента.
- Каждый исполнитель владеет только перечисленными файлами. Изменение чужой области сначала согласуется с ведущим.
- Если группы выполняются одновременно, использовать отдельные git worktree/ветки с префиксом `codex/`; ведущий интегрирует небольшие тематические коммиты.
- Перед началом исполнитель перечитывает актуальные файлы: wiki помогает ориентироваться, но исходный код остаётся источником истины.
- В группах 1–4 не запускать Jest, TypeScript, lint, Expo/Gradle build и ручные smoke-тесты. Разрешены только чтение кода, диагностический сбор метаданных и ревью diff без выполнения тестов.
- Тестовые файлы создаются или обновляются в группе 5, после завершения реализации. Это сознательное исключение из обычного TDD-процесса по требованию данного плана.
- Секреты, Firebase-конфиги, signing material и ключи не вставлять в этот файл, wiki, сообщения агентов или git.
- Финальный тестовый этап начинается только после завершения групп 1–4. Провал проверки возвращается ведущему соответствующей группы; после исправления повторяется затронутая часть и общий gate.

## Очерёдность и параллельность

- [ ] **Волна 1:** группы 1, 2 и 3 могут выполняться параллельно в изолированных worktree.
- [x] **Волна 2:** группа 4 выполняется параллельно с волной 1, но её интеграционные изменения применяются после подтверждений владельца проекта.
- [ ] **Волна 3:** ведущие групп 1–4 передают финальному ведущему список изменённых файлов, принятых решений и известных ограничений.
- [ ] **Волна 4:** группа 5 добавляет/обновляет тесты и выполняет единственную финальную проверку всего набора изменений.

---

## Группа 1 — Запуск, авторизация и завершение обучения

- [x] **Группа 1 полностью завершена и принята ведущим**

**Баланс сложности:** простой визуальный фикс splash-иконки и текстовых подсказок объединён со средними задачами клавиатуры/пароля и более сложным переходом между auth/onboarding/app navigation.

**Ведущий агент 1 — Auth & Launch Lead**

Отвечает за общий UX авторизации, отсутствие конфликтов в `src/i18n/*.json`, согласованность `RootNavigator` с auth store и интеграцию четырёх результатов. До раздачи задач фиксирует определения:

- «иконка при входе» — логотип на native splash/cold start, а не launcher icon на рабочем столе;
- после onboarding начальная страница — `Dashboard -> DashboardHome`;
- кнопка показа пароля доступна и на входе, и при регистрации;
- требования к паролю показываются постоянно на регистрации и отражают реальную политику из `src/utils/passwordPolicy.ts`.

### Исполнитель 1A — Splash/launch icon (простая задача)

**Файлы:**

- заменить placeholder: `assets/splash-icon.png`;
- сверить: `assets/icon.png`, `assets/adaptive-icon.png`;
- изменить при необходимости: `app.config.ts`, `app.json`.

- [x] Зафиксировать, что текущий `assets/splash-icon.png` является технической сеткой, а `icon.png` и `adaptive-icon.png` содержат GoFit-арт.
- [x] Подготовить настоящий splash-ассет на основе уже утверждённого GoFit-арта: центрированный безопасный силуэт, читаемый на фоне `#0F172A`, без технической сетки и обрезания по safe zone.
- [x] Оставить launcher/adaptive icon отдельными от splash; не подменять один тип ассета другим.
- [x] Синхронизировать пути, `resizeMode` и фон в `app.config.ts` и `app.json`, чтобы локальная и EAS-конфигурации не расходились.
- [x] Передать ведущему diff ассета и конфигурации без запуска Expo build.

### Исполнитель 1B — Видимость пароля и требования (средняя задача)

**Файлы:**

- создать: `src/components/PasswordField.tsx`;
- изменить: `src/components/TextField.tsx`;
- изменить: `src/screens/auth/LoginScreen.tsx`;
- изменить: `src/screens/auth/SignUpScreen.tsx`;
- изменить: `src/i18n/en.json`, `src/i18n/ru.json`, `src/i18n/he.json`.

- [x] Добавить в `TextField` безопасный слот правого accessory, не ломая ref, RTL, `accessibilityLabel`, padding и существующие вызовы.
- [x] Создать `PasswordField`, который локально управляет `secureTextEntry`, показывает иконку eye/eye-off и имеет локализованные accessibility labels «показать/скрыть пароль».
- [x] Перевести login и signup на один `PasswordField`, сохранив `autoComplete`, submit и существующую обработку ошибок.
- [x] Под полем регистрации постоянно показывать локализованный список фактических требований: минимум 12 символов, достаточная сложность, отсутствие идентификатора email и проверка по известным утечкам при доступной сети.
- [x] Сохранить индикатор силы пароля как дополнительную обратную связь; текст требований не должен исчезать при пустом поле.
- [x] Проверить diff на корректный RTL и доступную область нажатия не меньше 44×44 без запуска тестов.

### Исполнитель 1C — Никнейм над клавиатурой (простая/средняя задача)

**Файлы:**

- изменить: `src/screens/auth/NicknamePromptScreen.tsx`.

- [x] Заменить центрированный статический layout на `KeyboardAvoidingView` + прокручиваемый контейнер по паттерну Login/SignUp.
- [x] При фокусе гарантировать прокрутку поля и кнопки выше клавиатуры на Android и iOS; сохранить safe area и `keyboardShouldPersistTaps="handled"`.
- [x] Не менять автоматическое предложение никнейма из email и текущий контракт сохранения профиля.
- [x] Убедиться ревью diff, что вводимый текст использует цвет темы и поле не получает фиксированную высоту.

### Исполнитель 1D — Переход после onboarding (сложная задача)

**Файлы:**

- изменить: `src/screens/onboarding/ResultsPreviewScreen.tsx`;
- изменить при необходимости: `src/services/profile.ts`, `src/store/authStore.ts`;
- изменить при необходимости: `src/navigation/RootNavigator.tsx`, `src/navigation/AppTabs.tsx`.

- [x] Проследить полный state-flow: Firestore `onboardingComplete` → локальный cache → Zustand profile/currentProfile → условная ветка `RootNavigator`.
- [x] После успешного сохранения атомарно обновить оба локальных snapshot, необходимые стартовому экрану, до сброса onboarding draft.
- [x] Сделать переход в ветку `App` однозначным и сбрасывающим историю onboarding, чтобы Back не возвращал пользователя к вопросам.
- [x] Явно задать `Dashboard`/`DashboardHome` стартовым маршрутом нового app flow, не полагаясь на ранее сохранённую вкладку.
- [x] Не выполнять переход при частично записанном профиле или ошибке Firestore; сохранить текущую ошибку на экране и возможность повторить.

### Интеграция ведущего 1

- [x] Проверить отсутствие двух независимых реализаций password toggle и расхождений строк между `en/ru/he`.
- [x] Проверить, что splash-изменение не меняет Android package, iOS bundle identifier или signing-конфигурацию.
- [x] Проверить navigation diff на единственный источник истины `profile.onboardingComplete` и отсутствие гонки между cache/store.
- [x] Провести code review всех четырёх diff без запуска проверочных команд.
- [x] Записать для группы 5 точный список изменённых файлов и сценариев проверки.

Передача группе 5: изменены `assets/splash-icon.png`, `src/components/TextField.tsx`, `src/components/PasswordField.tsx`, `src/screens/auth/LoginScreen.tsx`, `src/screens/auth/SignUpScreen.tsx`, `src/screens/auth/NicknamePromptScreen.tsx`, `src/i18n/en.json`, `src/i18n/ru.json`, `src/i18n/he.json`, `src/screens/onboarding/ResultsPreviewScreen.tsx`, `src/services/profile.ts`, `src/store/authStore.ts`, `src/navigation/AppTabs.tsx`, `src/navigation/DashboardStack.tsx`. Добавить auth/splash/nickname/onboarding tests из группы 5 и обновить `src/services/__tests__/profile.test.ts` mock/assertions для Firestore `writeBatch`; проверить password RTL/accessibility, keyboard-safe nickname, atomic failure/retry onboarding и DashboardHome без Back в onboarding. Тесты и команды намеренно не запускались в группе 1.

---

## Группа 2 — Единый поиск еды, Open Food Facts и голосовые составные блюда

- [x] **Группа 2 полностью завершена и принята ведущим**

**Баланс сложности:** локальный текстовый фикс и обработка сетевой ошибки объединены с архитектурным выделением общего search pipeline и сложным разбором составной голосовой фразы.

**Ведущий агент 2 — Food Search Lead**

Сначала определяет общий контракт поиска, затем раздаёт экраны. Все способы добавления еды должны получать одинаковый ранжированный набор из:

1. недавно использованного локального индекса;
2. встроенной curated-базы;
3. Open Food Facts;
4. сохранённых premade dishes только там, где этот источник уместен (голосовой поиск/выбор готового блюда).

Open Food Facts остаётся обязательной удалённой попыткой для очищенных обычных запросов. Ошибка удалённого источника не должна превращаться в «нет интернета», если local/curated уже дали результаты.

### Этап 2.0 — Общий контракт ведущего (сложная архитектурная задача)

**Файлы:**

- создать: `src/services/foodSearch.ts`;
- изменить: `src/types/firestore.ts`;
- изменить при необходимости: `src/services/localFoodIndex.ts`, `src/services/curatedFoods.ts`, `src/services/openFoodFacts.ts`.

- [x] Ввести единый `FoodSearchResult` с `food`, `source`, стабильным id и метаданными частичного отказа источников.
- [x] Перенести в сервис параллельный вызов local/curated/Open Food Facts, единое dedupe и предсказуемое ранжирование с приоритетом полезных локальных результатов.
- [x] Зафиксировать partial-failure semantics: remote failure + local hits = результаты без network error; полный отказ/пустота remote без fallback = локализованная ошибка соответствующего типа.
- [x] Расширить `PremadeDishIngredient['source']` до `open_food_facts | curated_food | local_food | manual`, сохранив чтение старых документов.
- [x] Не менять правила Open Food Facts classifier и не разрешать non-food/неполные nutrition записи без существующего ручного completion flow.
- [x] Передать исполнителям стабильный интерфейс сервиса до параллельных правок экранов.

### Исполнитель 2A — Обычный поиск как эталон (средняя задача)

**Файлы:**

- изменить: `src/screens/meal/SearchFoodScreen.tsx`.

- [x] Удалить дублирование orchestration local/curated/Open Food Facts из экрана и использовать `foodSearch.ts`.
- [x] Сохранить meal-type/hour контекст локального ранжирования, debounce, loading skeleton и переход в `FoodDetail` с правильным `source`.
- [x] Отображать network error только по общему partial-failure контракту.
- [x] Сохранить локализованный результат и текущую блокировку невыбираемых продуктов.

### Исполнитель 2B — Добавление ингредиентов premade dish (средняя/сложная задача)

**Файлы:**

- изменить: `src/screens/meal/PremadeEditorScreen.tsx`;
- изменить при необходимости: `src/services/premadeDishes.ts`;
- изменить: `src/i18n/en.json`, `src/i18n/ru.json`, `src/i18n/he.json` только для строк premade search.

- [x] Перевести поиск ингредиентов с прямого `searchFoods()` на общий `foodSearch.ts`.
- [x] Исправить ложное `No internet connection`: local/curated результаты должны оставаться доступными при отказе Open Food Facts.
- [x] Сохранять фактический source выбранного ингредиента, а не принудительно `open_food_facts`.
- [x] Обновить подписи экрана: поиск идёт по всем базам приложения, а manual entry остаётся fallback.
- [x] Сохранить совместимость старых premade documents и корректный пересчёт totals независимо от source.

### Исполнитель 2C — Разбор `pork belly with noodles` (сложная задача)

**Файлы:**

- изменить: `src/services/foodSpeechParser.ts`.

- [x] Добавить строго ограниченное английское правило композиции, которое делит `pork belly with noodles` на два item: `pork belly` и `noodles`.
- [x] Для обеих частей без явной массы сохранить существующее default `100 g` поведение и предупреждение `missing_quantity`.
- [x] Не ослаблять существующие ограничения: quantity/unit не попадают в query; `100g of Chicken` → `Chicken`; `one Big Mac` → `big Mac` + `unsupported_count`; `chicken and rice` остаётся одним неоднозначным item.
- [x] Не делить выражение, если одна сторона `with` пустая, состоит только из количества/единицы или правило разрушает явно распознанную количественную конструкцию.
- [x] Не добавлять serving-size logging: это вне согласованной архитектуры.

### Исполнитель 2D — Голосовой resolver и экран review (сложная задача)

**Файлы:**

- изменить: `src/services/foodSpeechSearch.ts`;
- изменить при необходимости: `src/screens/meal/SpeechFoodSearchScreen.tsx`.

- [x] Перевести ordinary-food resolution на общий `foodSearch.ts`, сохранив отдельную обработку явных brand-запросов и premade dishes.
- [x] Для двух parsed items запускать независимый resolution и показывать две отдельные карточки выбора.
- [x] Сохранить возможность изменить food name/grams и выбрать альтернативу отдельно для `pork belly` и `noodles`.
- [x] Сохранить локализованный `meal.speechTranscriptAccessibilityLabel` без английского fallback в ru/he.
- [x] Сохранить Open Food Facts lookup для очищенных небрендовых запросов и текущий timeout/fallback характер.

### Интеграция ведущего 2

- [x] Проверить, что SearchFood, PremadeEditor и speech не содержат три расходящихся реализации dedupe/error semantics.
- [x] Проверить обратную совместимость source в Firestore и отсутствие миграции, требующей перезаписи всех пользовательских premade dishes.
- [x] Проверить при ревью примеры `pork belly with noodles`, `chicken and rice`, `100g of Chicken`, `one Big Mac` без запуска тестов.
- [x] Проверить локализации `en/ru/he` и отсутствие строки «Open Meal Facts» в пользовательском интерфейсе, если фактический источник — Open Food Facts.
- [x] Передать группе 5 список контрактов и edge cases.

---

## Группа 3 — Daily Menu, единые вопросные окна, Goals и вкладка More

- [x] **Группа 3 полностью завершена и принята ведущим**

**Баланс сложности:** простые dirty-state/layout правки объединены с исправлением Daily Menu и большим переиспользуемым механизмом модальных окон.

**Ведущий агент 3 — UI Modal Lead**

Сначала создаёт общий modal foundation, затем раздаёт экраны так, чтобы исполнители не редактировали одинаковые файлы. Унификация относится ко всем всплывающим окнам-вопросам с выбором действия; простые информационные/ошибочные сообщения можно оставить нативными, если они не требуют ответа пользователя.

### Этап 3.0 — Общая модальная основа (сложная архитектурная задача ведущего)

**Файлы:**

- создать: `src/components/ModalBackdrop.tsx`;
- создать: `src/components/AppBottomSheet.tsx`;
- создать: `src/components/AppConfirmDialog.tsx`;
- изменить: `src/components/SettingsPickerModal.tsx`.

- [x] Реализовать один lifecycle открытия/закрытия: плавная opacity-анимация backdrop синхронно с появлением surface.
- [x] Добавить закрытие по backdrop, Android hardware/edge-back через `onRequestClose` и доступный focus/modal semantics.
- [x] В `AppBottomSheet` поддержать нижнюю карточку, safe-area inset и жест закрытия вниз; системный edge-back должен приводить к тому же `onClose`.
- [x] В `AppConfirmDialog` поддержать title, body, cancel, primary и destructive action в стиле темы GoFit.
- [x] Защитить destructive callbacks от двойного нажатия и не разрешать backdrop tap случайно подтверждать действие.
- [x] Перевести существующий `SettingsPickerModal` на modal foundation без изменения его публичного поведения.
- [x] Зафиксировать публичные props компонентов для четырёх исполнителей до их параллельной работы.

### Исполнитель 3A — Daily Menu (сложная задача)

**Файлы:**

- изменить: `src/screens/dailyMenu/DailyMenuScreen.tsx`;
- изменить при необходимости: `src/services/dailyMenu.ts`.

- [x] Исправить кнопку «Изменить»: нажатие должно не только записать `replaceMealId`, но и явно открыть/сфокусировать выбор замены или прокрутить пользователя к нему.
- [x] После выбора блюда заменить ровно исходный meal id, очистить replace state/query и сохранить меню; Cancel должен выйти из режима замены без изменения меню.
- [x] Перевести ingredient details и register form на `AppBottomSheet`.
- [x] Сделать backdrop плавным, закрывать детали по нажатию снаружи, свайпу вниз и системному Back/edge gesture.
- [x] Не позволить нажатию внутри карточки проброситься в backdrop и случайно закрыть окно.
- [x] Сохранить независимость действий Change/Remove/Register от открытия ingredient details.

### Исполнитель 3B — Goals: dirty Save и обновление целей (средняя задача)

**Файлы:**

- изменить: `src/screens/more/GoalsScreen.tsx`.

- [x] Построить нормализованный initial snapshot после загрузки current profile и draft snapshot из всех редактируемых полей.
- [x] Вычислять `isDirty` сравнением нормализованных значений, а не простым «поле непустое», потому что часть полей предзаполнена.
- [x] Не рендерить кнопку «Сохранить», пока пользователь ничего не изменил; показать её после ввода, смены goal direction или сброса overrides.
- [x] После успешного сохранения обновить initial snapshot, чтобы кнопка снова исчезла.
- [x] Заменить системный вопрос `Recalculate your targets?` на `AppConfirmDialog`; валидационные и информационные сообщения не превращать в вопросы.

### Исполнитель 3C — More: высота списка и вопросы аккаунта (средняя задача)

**Файлы:**

- изменить: `src/navigation/MoreStack.tsx`;
- изменить: `src/screens/more/MoreScreen.tsx`.

- [x] Убрать пустой native header у `MoreHome`, который резервирует невидимую вертикальную область.
- [x] Привести root-layout к паттерну Dashboard/Stats: `Screen edges={['top']} noPadding` и явные horizontal/top padding у ScrollView content.
- [x] Сохранить координаты product walkthrough после изменения отступов; не закрывать первую секцию overlay-таргетом.
- [x] Перевести Logout, Sign out all devices и Delete account на `AppConfirmDialog` с правильными primary/destructive ролями.
- [x] Сохранить прежний порядок: подтверждение → async action → error handling; backdrop/Back всегда означает cancel.

### Исполнитель 3D — Остальные вопросные окна (средняя/сложная задача)

**Файлы:**

- изменить: `src/screens/connections/ConnectionsListScreen.tsx`;
- изменить: `src/screens/more/PremadeManageScreen.tsx`;
- изменить: `src/screens/meal/PremadeListScreen.tsx`;
- изменить: `src/screens/meal/BarcodeScanScreen.tsx`.

- [x] Заменить системные confirmation-вопросы Disconnect, Delete premade dish и Log non-food anyway на `AppConfirmDialog`.
- [x] Для каждого экрана хранить явный pending action/item, чтобы callback диалога работал с правильной записью.
- [x] Сбрасывать pending state после cancel, успешного действия и ошибки.
- [x] Не мигрировать простые одно-кнопочные error/info alerts в рамках этой задачи.

### Интеграция ведущего 3

- [x] Провести поиск всех `Alert.alert` и подтвердить: каждый alert с вопросом/двумя вариантами мигрирован, одно-кнопочные сообщения классифицированы как info/error.
- [x] Проверить одинаковую анимацию, отступы, radius, theme и destructive styling во всех новых диалогах.
- [x] Проверить, что исполнители 3B и 3C не создали собственные modal implementations.
- [x] Проверить режим замены Daily Menu на отсутствие скрытого state и невозможность заменить не ту карточку.
- [x] Передать группе 5 полный список модальных сценариев и layout-состояний.

---

## Группа 4 — Задачи, где нужна помощь владельца проекта: Firebase/signing keys

- [x] **Группа 4 полностью завершена совместно с владельцем проекта**

**Почему нужна помощь:** агент может безопасно собрать локальные package/fingerprint metadata и подготовить конфигурацию, но не должен угадывать целевой Firebase project, входить в чужую Firebase/Google Play Console или получать секретные файлы через чат/git.

**Ведущий агент 4 — Firebase Configuration Lead**

Координирует диагноста, владельца проекта и интегратора. Исходит из вероятной путаницы терминов: для Firebase Android обычно важны SHA-1/SHA-256 сертификаты подписи, тогда как SSH key относится к git/серверному доступу. Недавняя смена Android package на `org.gofit.app` также должна быть проверена как возможная причина.

### Исполнитель 4A — Безопасная диагностика

**Файлы/источники:**

- читать без копирования секретов: `app.config.ts`, `app.json`, `eas.json`, `.firebaserc`;
- читать только metadata локального ignored `google-services.json`;
- собрать fingerprints через Android signing metadata без вывода private key.

- [x] Сопоставить package/applicationId `org.gofit.app`, EAS project id и Firebase project alias.
- [x] Определить, какой поток сломан: Google Sign-In, Firebase App Check, обычный Firebase Auth, EAS build либо git SSH.
- [x] Составить таблицу только из безопасных данных: build type, package id, SHA-1, SHA-256, источник сертификата (debug/upload/Play App Signing).
- [x] Не печатать API keys, client secrets, service-account JSON, signing store password или private SSH key.

### Действия владельца проекта

- [x] Подтвердить ведущему 4, имеется ли в виду Firebase SHA fingerprint или git SSH key.
- [x] Подтвердить целевой Firebase project и то, что Android app зарегистрирован именно как `org.gofit.app`.
- [x] В Firebase Console добавить недостающие безопасно сверенные SHA-1/SHA-256 для нужных debug/EAS/Play сертификатов.
- [x] Для production сверить SHA-256 именно Google Play App Signing, а не только upload/local certificate.
- [x] Если нужен обновлённый `google-services.json`, сохранить его только как локальный ignored файл и/или EAS file secret `GOOGLE_SERVICES_JSON`; не отправлять содержимое в чат и не добавлять в git.
- [x] При Google Sign-In подтвердить корректные Android/Web OAuth clients и разрешённые package/fingerprint пары.
- [x] Сообщить ведущему 4 только факт завершения и безопасные идентификаторы/fingerprints, необходимые для сверки.

### Исполнитель 4B — Интеграция конфигурации

**Файлы:**

- изменить при необходимости: `app.config.ts`, `app.json`, `eas.json`, `.gitignore`;
- локально обновить, но не коммитить: `google-services.json`, `.env*`;
- внешне обновить при подтверждении владельца: EAS environment/file secrets.

- [x] Устранить расхождения package/client/config между local, preview и production profiles без hardcode секретов.
- [x] Оставить production Firebase/App Check материалы только в EAS/Firebase secret storage.
- [x] Проверить diff и staged list на отсутствие `google-services.json`, `.env`, keystore, service account и токенов.
- [x] Передать группе 5 безопасную матрицу ожидаемых auth-сценариев, не раскрывая credential values.

### Интеграция ведущего 4

- [x] Получить явное подтверждение владельца по каждому внешнему console-действию.
- [x] Если проблема всё-таки в git SSH, отделить её от Firebase-конфигурации и исправлять только доступ к нужному remote, не меняя Firebase SHA/OAuth настройки.
- [x] Зафиксировать причину: package mismatch, missing fingerprint, wrong OAuth client, App Check registration или SSH remote authentication.
- [x] Не отмечать группу завершённой, пока внешний источник истины не подтверждён владельцем.

---

## Группа 5 — Финальное тестирование всего плана

- [ ] **Группа 5 полностью пройдена; весь Fix Plan считается завершённым**

**Условие старта:** группы 1–4 отмечены завершёнными, их ведущие передали изменённые файлы и сценарии. Это единственная группа, где добавляются тесты и запускаются проверки.

**Ведущий агент 5 — Verification Lead**

Создаёт единый verification manifest, раздаёт независимые наборы тестерам, собирает результаты с кодами выхода. При падении возвращает дефект ведущему исходной группы и не исправляет production code молча.

### Тестер 5A — Auth, splash и navigation

**Тестовые файлы:**

- изменить/создать: `__tests__/appConfig.test.ts`;
- создать: `src/screens/auth/__tests__/PasswordFields.test.tsx`;
- создать: `src/screens/auth/__tests__/NicknamePromptScreen.test.tsx`;
- создать: `src/screens/onboarding/__tests__/ResultsPreviewScreen.test.tsx`;
- изменить при необходимости: `__tests__/App.integration.test.tsx`.

- [ ] Проверить config paths, отсутствие placeholder splash и согласованность `app.config.ts`/`app.json`.
- [ ] Проверить show/hide password на Login и SignUp, accessibility labels и постоянные требования к паролю в en/ru/he.
- [ ] Проверить keyboard-safe nickname layout программно и вручную на Android.
- [ ] Проверить успешный onboarding reset в `DashboardHome` и невозможность вернуться Back в onboarding.

Команды:

```powershell
npx jest --runTestsByPath __tests__\appConfig.test.ts src\screens\auth\__tests__\PasswordFields.test.tsx src\screens\auth\__tests__\NicknamePromptScreen.test.tsx src\screens\onboarding\__tests__\ResultsPreviewScreen.test.tsx __tests__\App.integration.test.tsx --runInBand
npx expo config --type public
```

### Тестер 5B — Единый food search и speech

**Тестовые файлы:**

- создать: `src/services/__tests__/foodSearch.test.ts`;
- изменить: `src/services/__tests__/openFoodFacts.test.ts`;
- изменить: `src/services/__tests__/foodSpeechParser.test.ts`;
- изменить: `src/services/__tests__/foodSpeechSearch.test.ts`;
- изменить: `src/screens/meal/__tests__/SpeechFoodSearchScreen.test.tsx`;
- создать: `src/screens/meal/__tests__/PremadeEditorScreen.test.tsx`;
- изменить при необходимости: `src/screens/meal/__tests__/AddMealModalScreen.test.tsx`.

- [ ] Проверить единый порядок local/curated/Open Food Facts и dedupe.
- [ ] Проверить remote failure с local/curated fallback без ложного network error и полный remote failure без fallback с корректной ошибкой.
- [ ] Проверить сохранение `source` у premade ingredients из каждой базы.
- [ ] Проверить `pork belly with noodles` как два item и два независимых выбора.
- [ ] Обязательно сохранить regression cases `chicken and rice`, `100g of Chicken`, `one Big Mac` и ru/he accessibility.

Команды:

```powershell
npx jest --runTestsByPath src\services\__tests__\foodSearch.test.ts src\services\__tests__\openFoodFacts.test.ts src\services\__tests__\foodSpeechParser.test.ts src\services\__tests__\foodSpeechSearch.test.ts src\screens\meal\__tests__\SpeechFoodSearchScreen.test.tsx src\screens\meal\__tests__\PremadeEditorScreen.test.tsx src\screens\meal\__tests__\AddMealModalScreen.test.tsx --runInBand
```

### Тестер 5C — Modal UI, Daily Menu, Goals и More

**Тестовые файлы:**

- создать: `src/components/__tests__/AppConfirmDialog.test.tsx`;
- изменить: `src/components/__tests__/SettingsPickerModal.test.tsx`;
- изменить: `src/screens/dailyMenu/__tests__/DailyMenuScreen.test.tsx`;
- создать: `src/screens/more/__tests__/GoalsScreen.test.tsx`;
- изменить: `src/screens/more/__tests__/MoreScreen.test.tsx`;
- изменить/создать targeted tests для `ConnectionsListScreen`, `PremadeManageScreen`, `PremadeListScreen`, `BarcodeScanScreen`.

- [ ] Проверить постепенный backdrop, backdrop cancel, Android `onRequestClose`, swipe-down и отсутствие подтверждения при cancel.
- [ ] Проверить Daily Menu: Change открывает режим выбора, нужная запись заменяется, детали закрываются всеми согласованными способами.
- [ ] Проверить Goals: Save скрыт в pristine state, появляется после каждого вида изменения и исчезает после save.
- [ ] Проверить MoreHome без пустого header gap и сохранность walkthrough target layout.
- [ ] Проверить все question dialogs: cancel, confirm, destructive, busy/double-tap protection.

Команды:

```powershell
npx jest --runTestsByPath src\components\__tests__\AppConfirmDialog.test.tsx src\components\__tests__\SettingsPickerModal.test.tsx src\screens\dailyMenu\__tests__\DailyMenuScreen.test.tsx src\screens\more\__tests__\GoalsScreen.test.tsx src\screens\more\__tests__\MoreScreen.test.tsx src\screens\connections\__tests__\ConnectionsListScreen.test.tsx src\screens\meal\__tests__\BarcodeScanScreen.test.tsx --runInBand
```

### Тестер 5D — Firebase/signing и device smoke

- [ ] На cold start проверить настоящий GoFit splash, отсутствие технической сетки и корректный переход в приложение.
- [ ] На устройстве с клавиатурой проверить nickname/password в en, ru и he; отдельно проверить RTL.
- [ ] Проверить email auth и Google Sign-In на том build profile, для которого владелец обновил Firebase fingerprints.
- [ ] Для Play build подтвердить App Check как `VALID`; sideload production APK не считать валидным Play Integrity сценарием.
- [ ] На Android проверить системный Back/edge gesture для bottom sheets и confirm dialogs.
- [ ] Зафиксировать build profile, package id и безопасный fingerprint, не прикладывая config/secrets.

### Общий автоматический gate ведущего 5

- [ ] Запустить TypeScript после всех targeted suites:

```powershell
npx tsc --noEmit
```

- [ ] Повторить обязательный speech acceptance gate из `AGENTS.md`:

```powershell
npx tsc --noEmit
npx jest --runTestsByPath src\services\__tests__\foodSpeechParser.test.ts src\services\__tests__\foodSpeechSearch.test.ts src\screens\meal\__tests__\SpeechFoodSearchScreen.test.tsx --runInBand
```

- [ ] Проверить Expo/native config после splash и Firebase изменений:

```powershell
npx expo config --type prebuild
```

- [ ] Проверить GitHub data safety перед любым commit/push:

```powershell
git status --short
git diff --cached --name-only --diff-filter=ACMR
git ls-files | Select-String -Pattern '\.env|google-services\.json|GoogleService-Info\.plist|\.jks|\.keystore|sentry\.properties|local\.properties|\.apk|\.aab|android/app/release/'
```

- [ ] Подтвердить отсутствие новых secrets, local machine state, screenshots, logs, build outputs и cache directories в staged/tracked files.
- [ ] Если проверка открыла durable знание, обновить соответствующую страницу GoFit wiki, `wiki/index.md` и добавить запись в `wiki/log.md` без секретов.
- [ ] Составить итоговую таблицу: задача → изменённые файлы → автоматическая проверка → ручной сценарий → результат.
- [ ] Отметить общий чекбокс группы 5 только после зелёных обязательных команд и пройденных device-сценариев.

---

## Матрица покрытия исходных задач

- [ ] Иконка при входе — группа 1A, тестер 5A/5D.
- [ ] Показ/скрытие пароля и требования — группа 1B, тестер 5A.
- [ ] Никнейм закрывается клавиатурой — группа 1C, тестер 5A/5D.
- [ ] `pork belly with noodles` как две составляющие — группа 2C/2D, тестер 5B.
- [ ] Daily Menu Change + плавное/закрываемое окно ингредиентов — группа 3A, тестер 5C/5D.
- [ ] Update Goal и единые окна-вопросы — группы 3B–3D, тестер 5C.
- [ ] Goals Save только после изменения — группа 3B, тестер 5C.
- [ ] Низкое начало списка More — группа 3C, тестер 5C.
- [ ] Ложный no-internet в добавлении из Open Food Facts — группа 2B, тестер 5B.
- [ ] Добавление еды использует все базы — группа 2.0/2A/2B/2D, тестер 5B.
- [ ] После onboarding открывается начальная страница — группа 1D, тестер 5A/5D.
- [x] Firebase/SSH/SHA keys — группа 4, тестер 5D.
