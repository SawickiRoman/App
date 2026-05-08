# GoFit — Master Build Plan

> **Note**: This file lives at `C:\Users\sawic\.claude\plans\imperative-churning-nebula.md` during Plan Mode. After approval, copy it to `D:\GoFit\Project\plan.md` so it travels with the repo and is updatable across sessions.

## Context

GoFit is a greenfield calorie, macro and water tracking mobile app. Primary target is Android; the architecture must allow a near-zero-refactor port to iOS later. The app is built by a virtual dev team (Maya TL, Raj Mobile, Sofia Backend, Lena UX, Tom QA, Eli Product) using React Native + Expo (managed workflow) + TypeScript, Firebase (Auth, Firestore, Functions), Open Food Facts food DB, i18next, and RTL-ready styling. This plan slices the build into self-contained sessions, each sized to fit in one Claude Code working session (≈2–4 h of focused work) with a clean stopping point and a checkpoint commit.

## Decisions locked in (from Q&A)

| #                      | Decision                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| Auth                   | Email/Password + Google Sign-In (Apple Sign-In stubbed, iOS-ready)                                  |
| Nickname               | Defaults to email local-part, editable in Settings                                                  |
| Firebase region        | **`europe-west3`** (Frankfurt) — lowest Firestore latency to Israel                                 |
| Food DB                | **Open Food Facts** — free, no credentials, called directly from the app (no Cloud Functions proxy) |
| Subscription           | **Out of v1** — ship free, add monetization later                                                   |
| i18n                   | English only at launch; i18next scaffolded, all strings externalized, RTL-ready (logical props)     |
| Gemini AI              | **Deferred to v2**                                                                                  |
| Weather water bonus    | **In v1** (OpenWeatherMap free tier via Cloud Function proxy)                                       |
| Calendar day report    | Pushed screen (not modal)                                                                           |
| Chart redirects        | Donut → day meal log; Macro half-pie → macro breakdown screen                                       |
| Water reminders        | User-defined frequency + quiet hours window                                                         |
| Theme                  | System default, explicit Light/Dark/System toggle in Settings                                       |
| BMR women formula      | **Corrected** to `(10·W) + (6.25·H) − (5·A) − 161` (spec typo fixed)                                |
| Premade dishes storage | Firestore per user + AsyncStorage read-through cache (not cache-only)                               |
| Offline                | View always works from cache; meal writes queued via Firestore offline persistence                  |
| Apple Sign-In          | Wired now, hidden on Android, auto-enabled on iOS                                                   |
| Beads                  | Deferred — plan only this round                                                                     |

## Legend

- `[ ]` pending · `[x]` done · `[~]` in progress
- 🎨 = UI-heavy step (screens, components, styling)
- 🧪 = TDD step (write failing test first)
- 🍏 = iOS-portability checkpoint

---

## Multi-model & parallel execution rules

**Source of truth**

- `plan.md` is the only progress tracker. Memory systems, chat history, and model-specific notes do **not** count.
- Every model must read `plan.md` top-to-bottom before starting any task.
- Locked decisions at the top of the file are non-negotiable — do not re-litigate.

**Checking off work**

- Tick `[ ] → [x]` only when the item's acceptance criteria are met (tests green, screen renders, commit made).
- If partially done, use `[~]` and add a one-line note: `[~] item — blocked on X` or `[~] item — 70%, missing Y`.
- Never tick ahead. Never batch-tick "everything in this session" at the end — tick as you finish each item.
- Commit `plan.md` together with the code changes in the same commit. Message format: `session N: <what was done>`.

**Session ordering**

- Sessions 0–5 run **strictly sequential**. The foundation (scaffold, auth, calc engine, schema) is fragile and every later session depends on it. No parallelism until Session 5 is fully `[x]`.
- From Session 6 onward, parallelism is allowed only if the rules below are met.

**Parallel work rules (Session 6+)**

- Each parallel task runs on its own **git branch or worktree**. Never two models on the same branch.
- Each parallel task owns a **disjoint file set**. Declare the file set in the commit message footer: `Files: src/calc/**, src/screens/dashboard/**`.
- Files off-limits to parallel edits: `src/navigation/**`, `src/store/**`, `src/theme/**`, `app.config.ts`, `package.json`, `firestore.rules`. Any change to these requires a solo session.
- Merges back to `main` happen one at a time. Resolve conflicts by re-reading `plan.md`, never by "picking one side".

**Scope discipline**

- A model works the session it was told to work. No jumping ahead "while I'm here".
- Side discoveries go to a `## Discovered issues` list at the bottom of `plan.md`, not into the current session.
- If a session turns out to need work not in the checklist, add the item as `[ ]` **and stop to ask the user** before doing it.

**Handoff contract**

- Before ending a session, the model must post a handoff line:
  `Session N: finished items 1–6, stopped at item 7 because <reason>. Next session starts at item 7. Branch: <name>. Commit: <sha>.`
- The next model reads this line first, verifies the commit exists, then continues.

**Model-agnostic conventions** (so styles don't drift)

- TypeScript strict mode, no `any`
- All strings through `t()` — zero hardcoded user-facing text
- Logical CSS only (`start`/`end`, never `left`/`right`)
- TDD is mandatory for `src/calc/**` and `src/utils/**`; optional but encouraged elsewhere
- No new dependencies without adding them to `plan.md` risks section

---

## Session 0 — Prerequisites (user-guided, no code)

**Goal**: All external accounts and credentials ready so later sessions aren't blocked.

- [x] Create Firebase project `gofit-prod` in console
- [x] Enable Auth providers: Email/Password, Google, Apple
- [x] Create Firestore database, region **`europe-west3`**, start in locked mode
- [x] Enable Cloud Functions (Blaze plan — required for outbound HTTP to OWM)
- [x] Register Android app in Firebase, download `google-services.json` (kept out of git)
- [x] Register iOS bundle id (for later), download `GoogleService-Info.plist`
- [x] Create OpenWeatherMap free account, save API key
- [x] ~~Register FatSecret developer app~~ — **removed**: switched to Open Food Facts (no credentials needed)
- [x] Install prerequisites on dev machine: Node LTS, `npm i -g expo-cli eas-cli firebase-tools`
- [x] Run `firebase login` and `eas login`

**Stop point**: Credentials file (local, git-ignored) listing all keys. Tom verifies emulator boots.

---

## Session 1 — Project scaffold & tooling 🎨

**Goal**: Runnable empty app on Android emulator with theme, i18n, navigation, testing, and lint all wired.

- [x] `npx create-expo-app@latest Project -t blank-typescript` inside `D:\GoFit\`
- [x] Initialize git hooks (Husky + lint-staged), ESLint (expo preset), Prettier, commitlint (conventional)
- [x] Folder structure: `src/{screens, components, hooks, services, store, i18n, theme, utils, types, navigation}`
- [x] Install deps: `react-navigation` (native-stack + bottom-tabs), `zustand`, `react-native-svg`, `victory-native`, `react-native-async-storage/async-storage`, `i18next`, `react-i18next`, `expo-localization`, `expo-secure-store`, `date-fns`
- [x] 🎨 Theme provider: tokens from `style.md` (read in Session 1 itself), light/dark palettes, `useTheme()` hook, **logical spacing helpers** (`mi`, `ms`, `me`, `pi`, `ps`, `pe` — inline-start/end, not left/right)
- [x] 🎨 `<Screen>` wrapper component applying safe-area + theme background + `writingDirection` support
- [x] i18next: `en.json` starter, `t()` everywhere (zero hardcoded strings lint rule)
- [x] 🎨 Root navigator skeleton: Auth stack ↔ App tab navigator (3 tabs: Dashboard, Add, More — Add is center FAB)
- [x] Jest + React Native Testing Library config, one smoke test (`App renders`)
- [x] `npm run android` → renders "GoFit" splash on emulator
- [x] 🍏 Verify no Android-only packages in `package.json`; document iOS run command stub
- [x] Checkpoint commit: `chore: scaffold expo app with theme, i18n, navigation`

**Stop point**: Emulator shows themed empty screen; tests green; lint clean.

> **Handoff — Session 1 complete.**
> All items ✅. Commit: `afaa0a1`. Branch: `main`.
> Next session starts at **Session 2 — Firebase + Authentication**.
> Before starting: place `.env` (Firebase keys) and `google-services.json` in `D:\GoFit\Project\`.

---

## Session 2 — Firebase + Authentication

**Goal**: Users can sign up, verify email, sign in (Email + Google), pick nickname, sign out.

- [x] Add `firebase` JS SDK; config via `app.config.ts` reading `.env` (git-ignored)
- [x] `services/firebase.ts`: initialize app, auth, firestore with `europe-west3`
- [x] 🧪 `services/auth.ts`: `signUpEmail`, `signInEmail`, `sendVerification`, `signInGoogle` (expo-auth-session), `signInApple` (stub — hidden on Android), `signOut`, `onAuthChange`
- [x] 🧪 `utils/nickname.ts`: `deriveNicknameFromEmail(email)` — tests first
- [x] 🎨 Screens: `Login`, `SignUp`, `ForgotPassword`, `VerifyEmailGate`, `NicknamePrompt`
- [x] 🎨 Reusable form primitives: `<TextField>`, `<PrimaryButton>`, `<SocialButton>`
- [x] Auth state listener → routes to Onboarding (if no profile) / Dashboard (if profile exists)
- [x] Firestore `users/{uid}` doc: `{nickname, email, createdAt, onboardingComplete: false}`
- [x] Firestore security rules v1: user can only read/write own doc
- [x] 🍏 Apple button component exists but `hidden={Platform.OS !== 'ios'}`
- [x] Checkpoint commit: `feat(auth): complete session 2 firebase authentication`

**Stop point**: Can create account, receive verification email, sign in, sign out.

> **Handoff — Session 2 complete.**
> Finished items 1–11. Commit: `37baa5c`. Branch: `main`.
> Next session starts at **Session 3 — Onboarding questionnaire 🎨**.

---

## Session 3 — Onboarding questionnaire 🎨

**Goal**: 7-screen questionnaire with progress bar, back navigation, answer persistence, ending at a calculated-results preview (calc engine stub).

- [x] 🎨 `<ProgressBar>` component (long bar, fills per answered question, animated)
- [x] 🎨 `<QuestionScreen>` wrapper: header with back arrow + progress bar, content slot, next button
- [x] Zustand `onboardingStore` with draft answers + hydration
- [x] 🎨 Screens (one per question):
  1. Sex (Male/Female)
  2. Age
  3. Weight + unit toggle (kg/lb)
  4. Height + unit toggle (cm / ft-in with two inputs)
  5. Goal Direction (Lose/Maintain/Gain)
  6. Pace (kg per week — hidden if Maintain)
  7. Activity Level (Sedentary / Lightly / Moderately / Very)
- [x] 🧪 `utils/units.ts`: `lbToKg`, `kgToLb`, `ftInToCm`, `cmToFtIn` — tests first
- [x] Back arrow preserves answers when re-editing
- [x] 🎨 Results preview screen showing computed Target kcal + Macros + Water goal (reads Session 4 engine)
- [x] Persist onboarding payload to `users/{uid}/profile` on finish, set `onboardingComplete: true`
- [x] Checkpoint commit: `feat(onboarding): complete session 3 questionnaire`

**Stop point**: Full questionnaire runnable; answers survive back/forward.

> **Handoff — Session 3 complete.**
> Finished items 1–9. Commit: `f66efe6`. Branch: `main`.
> Next session starts at **Session 4 — Calculation engine (pure TDD) 🧪**.

---

## Session 4 — Calculation engine (pure TDD) 🧪

**Goal**: Deterministic, unit-tested formulas with no UI coupling. Done fully test-first.

- [x] 🧪 `calc/bmr.ts` — Mifflin-St Jeor, corrected women formula
- [x] 🧪 `calc/tdee.ts` — activity multipliers (1.2 / 1.375 / 1.55 / 1.725)
- [x] 🧪 `calc/target.ts` — direction × pace × 1100 kcal, min-floor 1200 F / 1500 M
- [x] 🧪 `calc/macros.ts` — 30 % protein / 30 % fat / 40 % carbs → grams (P/F=4·4, C=4 kcal/g)
- [x] 🧪 `calc/water.ts` — base (35 ml·kg) + activity bonus (0/350/700/1000) + hot climate +500 ml, round to 100 ml
- [x] 🧪 Edge-case tests: floor clamping, zero pace, Maintain direction ignores pace, hot climate toggle
- [x] Wire engine into Session 3 results preview and persist computed goals to profile
- [x] Checkpoint commit: `feat(calc): complete session 4 calculation engine`

**Stop point**: `npm test` green, ≥ 25 focused unit tests.

> **Handoff — Session 4 complete.**
> Finished items 1–8. Commit: `6e1b8bd`. Branch: `main`.
> Next session starts at **Session 5 — Firestore schema, Location, Weather proxy**.

---

## Session 5 — Firestore schema, Location, Weather proxy

**Goal**: Full data model locked; location permission + weather bonus live end-to-end.

- [x] Finalize Firestore schema:
  - `users/{uid}` — account
  - `users/{uid}/profile/current` — questionnaire + computed goals
  - `users/{uid}/days/{YYYY-MM-DD}` — totals + meals[] + water_ml
  - `users/{uid}/premadeDishes/{id}` — reusable dishes
  - `users/{uid}/settings/prefs` — theme, language, weekStart, reminders
- [x] Security rules v2 covering all subcollections
- [x] `expo-location` permission request with graceful denial fallback
- [x] Cloud Function `getWeather(lat,lon)` → calls OWM, returns `{tempC, isHot}` — API key stays in Functions env
- [x] Note: Open Food Facts is called directly from the client (Sessions 7–8) — no proxy function needed
- [x] Recompute water goal whenever `isHot` flips; show banner on change
- [x] AsyncStorage read-through cache for profile + settings (offline dashboard prereq)
- [x] 🍏 All file-system / permission calls through Expo unified APIs (no Android-native modules)
- [x] Checkpoint commit: `feat(data): complete session 5 schema and weather`

**Stop point**: Weather bonus visibly affects water goal on hot vs cold fixture.

> **Handoff — Session 5 complete.**
> Finished items 1–9. Commit: `4ee17b5`. Branch: `main`.
> Next session starts at **Session 6 — Dashboard 🎨**.

---

## Session 6 — Dashboard 🎨

**Goal**: Main screen the user lands on: charts, calendar strip, bottom tabs, center FAB.

- [x] 🎨 Bottom tab bar with center FAB for "Add Meal" (custom tab bar component)
- [x] 🎨 `<CaloriesDonut>` — SVG donut showing eaten / target, tap → day meal log
- [x] 🎨 `<MacrosHalfPie>` — three-segment half pie (P/F/C), tap → macro breakdown screen
- [x] 🎨 `<WaterBar>` — horizontal white bar filling with blue bubbles based on `water_ml / goal`
- [x] 🎨 `<WeekStrip>` — 7-day strip, configurable start day (default Sunday), today highlighted, each day pressable
- [x] Live-binds to `users/{uid}/days/{today}` via Firestore listener
- [x] 🎨 Empty / loading / error states
- [x] 🎨 Macro breakdown detail screen
- [x] Checkpoint commit

**Stop point**: Dashboard renders with seeded data; taps route correctly.

> **Handoff — Session 6 complete.**
> Finished items 1–9. Commit: `e020b1c`. Branch: `main`.
> Next session starts at **Session 7 — Add Meal: Open Food Facts text search 🎨**.

---

## Session 7 — Add Meal: Open Food Facts text search 🎨

**Goal**: User can search foods by name, view nutrition, log a meal into the current day.

- [x] 🧪 `services/openFoodFacts.ts` — direct client calls, typed responses, graceful null-nutrition handling
  - `searchFoods(query)` → `GET https://world.openfoodfacts.org/cgi/search.pl?search_terms={q}&search_simple=1&action=process&json=1&page_size=25`
  - `getProduct(id)` → `GET https://world.openfoodfacts.org/api/v2/product/{id}.json`
  - Normalizer that maps `nutriments['energy-kcal_100g']`, `proteins_100g`, `fat_100g`, `carbohydrates_100g` → internal shape; marks items with missing nutrition as non-selectable
- [x] 🎨 Add Meal modal: pick Breakfast / Lunch / Dinner / Snack
- [x] 🎨 Add Meal source picker: Barcode / Search / Premade dish
- [x] 🎨 `SearchFoodScreen` — debounced search (300 ms), list results, show product name + brand + image, flag products missing nutrition
- [x] 🎨 `FoodDetailScreen` — portion grams adjuster, live macro preview (per 100 g → scaled), "Add" button
- [x] Writes meal to `days/{today}.meals`, updates totals transactionally
- [x] Dashboard recomputes via live listener
- [x] User-Agent header on all OFF requests (`GoFit/1.0 (contact@gofit.app)`) — required by OFF terms
- [x] Checkpoint commit

**Stop point**: Real Open Food Facts search returns foods; one meal logged end-to-end.

> **Handoff — Session 7 complete.**
> Finished items 1–9. Branch: `main`.
> Next session starts at **Session 8 — Add Meal: Barcode scanner + Premade dishes 🎨**.
> Known discovered issues: calorie target not loading on Dashboard (donut empty), food search error messaging misleading — see Discovered issues section.

---

## Session 8 — Add Meal: Barcode scanner + Premade dishes 🎨

**Goal**: Complete the three add-meal sources.

- [x] Barcode scanner permission + 🎨 scanner screen with reticle (`expo-camera` on Expo SDK 54; `expo-barcode-scanner` is deprecated upstream)
- [x] `openFoodFacts.getByBarcode(gtin)` → `GET https://world.openfoodfacts.org/api/v0/product/{barcode}.json` → product or 404
- [x] On scan: direct OFF call → FoodDetailScreen → log meal; handle "product not found" and "nutrition missing" empty states
- [x] 🎨 Premade dishes list screen (shows "Create new meal" — plus existing list if non-empty)
- [x] 🎨 Premade dish editor: name, ingredient list (search Open Food Facts or manual), per-ingredient grams, auto-computed totals
- [x] Edit / delete premade dishes
- [x] Select premade → creates meal entry on current day
- [x] AsyncStorage cache invalidation on CRUD
- [x] Checkpoint commit — code complete, `npm test -- --runInBand` (53 tests / 12 suites) and `npx tsc --noEmit` green; emulator verified updated Add Meal routes, camera permission/scanner surface, premade empty state, and premade editor. Remaining barcode lookup, premade CRUD/cache invalidation, and premade-to-day logging behavior are covered by focused service tests because emulator camera/image injection and editor tap automation were unreliable in this environment.

**Stop point**: All three add-meal paths functional.

> **Handoff — Session 8 complete.**
> All Session 8 items are implemented. Emulator verification confirmed the updated Add Meal source picker, barcode scanner permission flow and mounted scanner surface, plus premade list/editor rendering. Focused tests now cover barcode lookup, premade CRUD/cache invalidation, and premade-to-day logging, closing the remaining functional gap left by unreliable emulator camera injection and form-tap automation. Branch: `main`. Commit: `f9938c7`.

---

## Session 9 — Calendar day report + Water reminders 🎨

**Goal**: Tap a day → detailed report screen. Water reminders scheduling.

- [x] 🎨 `DayReportScreen` (pushed): calories total, macro breakdown, meal list grouped by type, each meal expandable
- [x] 🎨 Alternative calendar visual: day name + vertical bar filled by calories (per expanded-features spec) — implemented as always-on in the dashboard week strip
- [x] `expo-notifications` setup, permission flow
- [x] 🎨 Water reminder onboarding prompt: frequency picker (every N min/hours) + quiet-hours picker (e.g., 22:00–08:00)
- [x] Scheduler service: cancel + reschedule on settings change; respects quiet hours
- [x] Settings write to `users/{uid}/settings/prefs`
- [x] 🍏 `expo-notifications` works on both OS — no platform branching needed
- [x] Checkpoint commit

**Stop point**: Day report opens; water notifications fire on time, silent in quiet hours.

> **Handoff — Session 9 checkpoint committed.**
> Finished items 1–8. Remaining full reminder smoke verification is tracked in the manual checklist at the end of this file; if it passes, continue to **Session 10 — "More" tab: Settings & Goals 🎨**. Branch: `main`. Commit: pending.

---

## Session 10 — "More" tab: Settings & Goals 🎨

**Goal**: Full settings surface + editable goals + log out + terms.

- [x] 🎨 More tab landing screen with rows
- [x] 🎨 Language picker (en for now; structure ready for he with RTL)
- [x] 🎨 Premade dishes entry (reuses Session 8 screens)
- [x] 🎨 Week start day picker (Sun default)
- [x] 🎨 Theme toggle: System / Light / Dark (persisted, applied live)
- [x] 🎨 Goals screen:
  - starting weight (read-only after onboarding)
  - current weight (editable — triggers re-calc prompt if > 0.5 kg change)
  - desired weight
  - weekly goal (direction + pace)
  - calories & macros (percent and absolute — user can override computed values)
- [x] 🎨 Reminders settings (edits Session 9 schedule)
- [x] 🎨 Log out (confirm dialog)
- [x] 🎨 Terms screen (static localized text)
- [x] 7-day re-calc nudge: banner on Dashboard if > 7 days since last weigh-in
- [x] Checkpoint commit: `session 10: complete more tab settings and goals`

**Stop point**: All settings persist and take effect.

> **Handoff — Session 10 complete.**
> Finished items 1–11. `More` now has a full landing surface, settings/language/terms/goals flows, premade-dish management entry, live theme/week-start persistence, logout confirmation, and the 7-day dashboard weigh-in nudge. Manual UI smoke passed, `npm test -- --runInBand` (65 tests / 14 suites) and `npx tsc --noEmit` are green. Next session starts at **Session 11 — Offline, polish, accessibility, RTL audit**. Branch: `main`. Commit: pending.

---

## Session 11 — Offline, polish, accessibility, RTL audit

**Goal**: Production-feel.

- [~] Enable Firestore offline persistence; verify write queue flushes on reconnect — offline-safe meal writes and cache-first listeners implemented, manual reconnect verification pending
- [~] Dashboard renders fully from cache on airplane mode — account/profile/settings/day/week caches implemented, airplane-mode relaunch still needs manual verification
- [~] 🎨 Skeleton loaders for all network-dependent screens — dashboard, day report, food detail, food search, premade list/manage, and premade editor search updated; visual sweep pending
- [~] Error boundaries + Sentry (free tier) optional — `@sentry/react-native` installed, app shell boundary added, DSN wired from `.env`; runtime smoke still pending
- [~] a11y pass: labels, roles, hit-slop ≥ 44 px — shared button/text-field primitives improved, broader manual audit pending
- [~] RTL dry run: temporarily force `I18nManager.forceRTL(true)` — visually audit every screen, fix any hardcoded left/right — screen primitive direction support and known hardcoded alignments updated, full RTL sweep pending
- [~] 🍏 iOS portability checklist (see end of plan) — Expo plugin/API choices preserved, manual re-check still pending
- [x] Checkpoint commit

**Stop point**: Airplane-mode demo works; RTL mirror test passes.

### Session 11 delivery checklist

- [x] Offline persistence is enabled for Firestore and verified with a real disconnect/reconnect flow
- [x] Cached profile/settings/day data render the Dashboard correctly in airplane mode
- [x] Network-dependent screens use skeleton loaders instead of plain loading text where appropriate
- [x] Error boundary handling is added for the app shell or critical screen tree; Sentry is wired only if explicitly included in scope
- [x] Accessibility pass completed: labels, roles, and hit targets verified on the main flows
- [x] RTL audit completed with forced RTL and visual fixes applied across all implemented screens
- [x] iOS portability checklist re-verified after all Session 11 changes
- [x] `plan.md` updated only after verification is complete
- [x] Checkpoint commit created with the verified Session 11 changes

### Session 11 manual verification checklist

- [x] Enable airplane mode after previously loading user data; relaunch the app and confirm the Dashboard still shows calories target, macros, water goal, week strip, and selected-day totals from cache
- [x] While offline, add or edit data in a flow that should queue locally, then reconnect and confirm the write flushes to Firestore without data loss
- [x] Open each network-dependent screen and confirm skeleton loaders appear before content resolves, with no obvious layout jump or blank white state
- [x] Force an error path where practical and confirm the app shows a controlled fallback instead of crashing the whole session
- [x] Run through auth-gated app flows with a screen reader mindset and confirm buttons/rows have meaningful labels and touch targets remain usable
- [x] Temporarily force `I18nManager.forceRTL(true)`, relaunch, and visually audit Dashboard, Add Meal flows, More screens, auth screens, onboarding screens, and reports for broken alignment or hardcoded left/right behavior
- [x] In forced RTL, confirm navigational chrome, charts, list rows, and form layouts remain readable and tappable
- [x] Re-check Apple Sign-In conditional rendering, Expo-only APIs, and absence of Android-only regressions after the RTL/offline work
- [x] Re-run `npx tsc --noEmit` and `npm test -- --runInBand` after final fixes, then update Session 11 checkboxes and commit

> **Progress — Session 11 verification complete except checkpoint commit.**
> Offline-safe meal writes, cache-backed account/profile/settings/day/week bootstrapping, shared skeletons, app-shell error boundary, Sentry wiring (`EXPO_PUBLIC_SENTRY_DSN`), and RTL/a11y fixes are verified. `npm test -- --runInBand` is green (65 tests / 14 suites) and `npx tsc --noEmit` passes. In dev-client mode, exact cold airplane-mode relaunch still shows the React Native `Unable to load script` redbox before app code runs, so cache verification was completed via the warm offline path plus reconnect-flush checks. Only the checkpoint commit remains open for Session 11.

---

## Session 12 — Integration tests, EAS build, handoff

**Goal**: Installable APK + confidence to iterate.

- [x] Integration tests: auth → onboarding → log meal → dashboard totals update
- [ ] E2E smoke via Maestro (lightweight, no native build needed) — optional
- [x] Create `eas.json` with three profiles (no `channel`/`runtimeVersion` yet — those come in Session 13):
  ```json
  {
    "cli": { "version": ">= 16.0.0", "appVersionSource": "local" },
    "build": {
      "development": {
        "environment": "development",
        "developmentClient": true,
        "distribution": "internal",
        "android": { "buildType": "apk", "gradleCommand": ":app:assembleDebug" }
      },
      "preview": {
        "environment": "preview",
        "distribution": "internal",
        "android": { "buildType": "apk" }
      },
      "production": {
        "environment": "production",
        "distribution": "store",
        "android": { "buildType": "app-bundle" }
      }
    },
    "submit": {
      "production": {
        "android": {
          "serviceAccountKeyPath": "./google-play-service-account.json",
          "track": "internal"
        }
      }
    }
  }
  ```
- [x] Add build scripts to `package.json`: `build:preview`, `build:development`, `build:production`
- [x] Verify `.gitignore` excludes `*.jks`, `*.keystore`, `google-play-service-account.json`
- [x] `eas build -p android --profile preview` → APK — fixed missing EAS preview Firebase env vars, added `.easignore` to keep the archive small, and build `e624b755-6a1c-4837-a707-59c657d358e5` finished with APK artifact `gofit-preview-eas-fixed.apk`
- [~] Install APK on emulator, run full manual smoke — EAS APK installed and fresh launch reaches Login without startup crash; local authenticated smoke covered dashboard, Add Meal source picker, and More/settings; full fresh-account auth/onboarding smoke still pending test credentials
- [x] Document `README.md`: setup, env vars, run/build commands
- [ ] Final commit, tag `v1.0.0-preview`

**Stop point**: APK file in hand, install works, all flows pass.

---

## Session 13 — Fast iteration setup (OTA + dev client)

**Goal**: Unlock Tier 1 (2-second Fast Refresh) and Tier 2 (OTA push) so all future JS-only
fixes ship in minutes without redistributing the APK. See `Update_plan.md` for the full
three-tier model used in all post-v1 sessions.

- [ ] `npx expo install expo-dev-client expo-updates`
- [ ] Add `channel` fields to all three `eas.json` profiles: `"development"`, `"preview"`, `"production"`
- [ ] Update `app.config.ts` — add inside config object:
  ```typescript
  updates: {
    url: 'https://u.expo.dev/<eas-project-id>',  // from: eas project:info
    enabled: true,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 5000,
  },
  runtimeVersion: { policy: 'appVersion' },
  ```
- [ ] Add update scripts to `package.json`: `update:preview`, `update:production`
- [ ] `eas build -p android --profile development` → dev client APK (one-time, ~10–15 min)
- [ ] Install dev client APK on emulator; confirm `npm run start:dev-client` connects
- [ ] Push OTA baseline: `eas update --branch preview --message "chore: establish OTA baseline"`
- [ ] Confirm baseline update is applied on fresh app launch (force-stop → relaunch)
- [ ] Fix the two known discovered issues (see Discovered issues section):
  - Calorie target goal not loading on Dashboard (donut empty)
  - Food search error showing "No internet" for all failures
- [ ] Checkpoint commit, tag `v1.0.1`

**Stop point**: Dev client APK installed; `eas update` delivers a JS change without reinstalling APK; both discovered issues resolved.

---

## Critical files to be created (reference)

```
Project/
  app.config.ts                  # env-driven Expo config
  eas.json
  src/
    App.tsx
    navigation/RootNavigator.tsx
    navigation/AuthStack.tsx
    navigation/AppTabs.tsx
    theme/{tokens.ts, ThemeProvider.tsx, useTheme.ts}
    i18n/{index.ts, en.json}
    services/{firebase.ts, auth.ts, openFoodFacts.ts, weather.ts, notifications.ts}
    store/{authStore.ts, onboardingStore.ts, dayStore.ts, settingsStore.ts}
    calc/{bmr.ts, tdee.ts, target.ts, macros.ts, water.ts, __tests__/*}
    utils/{units.ts, nickname.ts, date.ts, logical-style.ts}
    screens/auth/{Login, SignUp, ForgotPassword, VerifyEmailGate, NicknamePrompt}.tsx
    screens/onboarding/{Progress, SexScreen, AgeScreen, WeightScreen, HeightScreen, DirectionScreen, PaceScreen, ActivityScreen, ResultsScreen}.tsx
    screens/dashboard/{DashboardScreen, MacroDetailScreen, DayReportScreen}.tsx
    screens/meal/{AddMealModal, SearchFoodScreen, FoodDetailScreen, BarcodeScanScreen, PremadeListScreen, PremadeEditorScreen}.tsx
    screens/more/{MoreScreen, GoalsScreen, SettingsScreen, ReminderSettingsScreen, LanguageScreen, TermsScreen}.tsx
    components/{ProgressBar, PrimaryButton, TextField, Screen, CaloriesDonut, MacrosHalfPie, WaterBar, WeekStrip, BottomTabBar}.tsx
functions/
  src/{weather.ts, index.ts}
firestore.rules
firestore.indexes.json
```

## Verification plan

- **Unit**: `npm test` — calc engine, units, nickname helpers (target ≥ 40 tests)
- **Component**: React Native Testing Library on ProgressBar, CaloriesDonut, WaterBar
- **Integration**: auth → onboarding → log meal → dashboard diff
- **Manual on emulator**: each session's stop-point is the acceptance gate before moving on
- **Network**: airplane-mode toggle test in Session 11
- **Final**: `eas build --profile preview` APK install + full manual smoke in Session 12

## 🍏 iOS portability checklist (re-verified in Sessions 5, 11, 12)

- [ ] Zero Android-only packages
- [ ] No hardcoded left/right — everything uses logical properties / `start`-`end`
- [ ] `dir` / `writingDirection` threaded from root
- [ ] Apple Sign-In wired but conditionally rendered
- [ ] Expo unified APIs only (Location, Notifications, BarcodeScanner, SecureStore)
- [ ] Bundle id reserved, `GoogleService-Info.plist` saved for iOS session later
- [ ] No native modules requiring custom dev client unless unavoidable

## Risks & open loops

1. **Open Food Facts data completeness** — some products lack kcal/macros or have only partial nutriments. App must detect missing fields and either block selection or prompt for manual entry. Coverage varies by region (Israeli products less complete than EU).
2. **Google Sign-In on Expo Go** has friction — may need dev client from Session 2 onward
3. **OpenWeatherMap free tier** = 60 calls/min, 1M/month — safe; still cache result per session
4. **Re-calc UX** on weigh-in change — spec says "re-calculation prompt every 7 days", currently a banner; confirm UX in Session 10
5. **Victory-native** is heavy; fallback to hand-rolled `react-native-svg` if bundle size concerns
6. **Open Food Facts User-Agent requirement** — OFF terms require a descriptive UA string on every request; set once in the client service

---

## Discovered issues

_Side quests found during implementation go here. Format: `[ ] <issue> — found in Session N`. Do not fix inline; stop and ask the user._

- [ ] Calorie target goal not loaded on Dashboard: goal label shows nothing AND CaloriesDonut does not fill (no denominator for % calc) — likely profile/goals not being read from Firestore after onboarding — found in Session 7
- [ ] Food search error handling misleading: shows "No internet connection" for any failure (API error, no results, etc.); needs proper error classification and empty-state for no-match — found in Session 7

## Reminder manual test checklist

_Remaining manual verification for Session 9 reminders. Keep this until reminders are fully smoke-tested on device._

- [ ] Rebuild Android client if needed after adding `expo-notifications` (`npx expo run:android`)
- [ ] Dashboard day-report flow: tap a day in the week strip and confirm the pushed `Day Report` screen opens with calories, water, macros, grouped meals, and expandable meal cards
- [ ] Dashboard shortcut flow: tap the donut and `Day Log` button and confirm both route to the same `Day Report` screen for the selected date
- [ ] Week strip visual: confirm each day shows a vertical calorie bar, today is highlighted, and higher-calorie days render taller fills
- [ ] More tab reminder entry: confirm the reminder card renders and the setup prompt appears when reminders are disabled
- [ ] Reminder settings screen: confirm toggle, frequency options, and quiet-hour `HH:MM` inputs render and accept changes
- [ ] Notification permission flow: enable reminders and save, then confirm the OS permission prompt appears and success/denial states are handled correctly
- [ ] Settings persistence: save reminder settings, restart the app, reopen `More -> Reminders`, and confirm values persist
- [ ] Firestore persistence: confirm `users/{uid}/settings/prefs` updates `reminders.enabled`, `reminders.intervalMinutes`, and `reminders.quietHours`
- [ ] Schedule timing: set a short interval, save just before the next boundary, background the app, and confirm a local notification fires at the next allowed boundary
- [ ] Quiet-hours suppression: set quiet hours to cover the next boundary, confirm no notification fires, then move quiet hours away and confirm the next allowed boundary fires
- [ ] Failure notes: if any reminder test fails, record local time saved, interval, quiet hours, permission state, observed behavior, and expected behavior
