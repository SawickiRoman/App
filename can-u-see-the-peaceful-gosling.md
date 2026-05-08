# GoFit — Fix & Improvement Tracker

> **How to use:** Check off each box as you complete it. Come back any time to see what's left.
> Progress is tracked per task — each phase has its own verify step before moving on.

---

## Phase 1 — Quick UI Polish

_Low-risk, high-visibility. Start here._

### 1.1 Bottom tab bar — remove top line

- [x] Remove `borderTopWidth: StyleSheet.hairlineWidth` → [BottomTabBar.tsx:89](D:/GoFit/Project/src/components/BottomTabBar.tsx)
- [x] Remove `borderTopColor` from container style → [BottomTabBar.tsx:16](D:/GoFit/Project/src/components/BottomTabBar.tsx)
- [x] Check `paddingBottom` on scrollable screens so last row isn't hidden under the bar → [DashboardScreen.tsx](D:/GoFit/Project/src/screens/dashboard/DashboardScreen.tsx)

### 1.2 Plus (FAB) button — bigger and higher

- [x] Increase `width/height` from 58 → **64** → [BottomTabBar.tsx:108-109](D:/GoFit/Project/src/components/BottomTabBar.tsx)
- [x] Update `borderRadius` to 32 (perfect circle)
- [x] Move button higher: `marginTop` from -36 → **-46** → [BottomTabBar.tsx:113](D:/GoFit/Project/src/components/BottomTabBar.tsx)
- [x] Increase icon font size 30 → **34** → [BottomTabBar.tsx:122](D:/GoFit/Project/src/components/BottomTabBar.tsx)
- [ ] Verify button doesn't clip; adjust `minHeight: 84` if needed

### 1.3 Calories ring widget — remove "Remaining" / "Target" labels

- [x] Delete entire `metricsRow` block (lines 79–92) → [CaloriesDonut.tsx](D:/GoFit/Project/src/components/CaloriesDonut.tsx)
- [x] Remove unused `remaining` variable (line 18)
- [x] Delete unused `metric`, `metricsRow`, `metricLabel`, `metricValue` styles

### ✅ Phase 1 Verify

- [ ] `npx expo start` — dashboard looks correct on light + dark theme
- [ ] No line above tab bar
- [ ] FAB floats clearly above bar edge
- [ ] Calorie card shows only ring + "Calories" eyebrow + "X / Y kcal" title

---

## Phase 2 — Settings Screen Cleanup

_Pure string + layout changes._

### 2.1 Remove explanatory subtitles

- [x] Remove render of `t('settings.subtitle')` → [SettingsScreen.tsx](D:/GoFit/Project/src/screens/more/SettingsScreen.tsx)
- [x] Remove render of `t('settings.themeBody')`
- [x] Remove render of `t('settings.weekStartBody')`
- [x] Delete key `settings.subtitle` from `en.json`, `he.json`, `ru.json`
- [x] Delete key `settings.themeBody` from all 3 locale files
- [x] Delete key `settings.weekStartBody` from all 3 locale files

### 2.2 Rename "Week Starts On" → "Week starting date"

- [x] Update `more.weekStart` in `en.json` → "Week starting date"
- [x] Update `more.weekStart` in `ru.json` → "Дата начала недели" _(confirm with user)_
- [x] Update `more.weekStart` in `he.json` → "תאריך תחילת השבוע" _(confirm with user)_

### 2.3 Language screen — clean up + pin active language on top

- [x] Remove body paragraph `t('settings.languagePickerBody')` → [LanguageScreen.tsx:50](D:/GoFit/Project/src/screens/more/LanguageScreen.tsx)
- [x] Remove Active/Done badge render (lines ~87)
- [x] Sort languages: active language first, rest below in fixed order
- [x] Keep primary-color border highlight; optionally add a checkmark icon
- [x] Delete key `settings.active` from all 3 locale files (if unused elsewhere)
- [x] Delete key `common.done` from all 3 locale files (if unused elsewhere)
- [x] Delete key `settings.languagePickerBody` from all 3 locale files

### ✅ Phase 2 Verify

- [ ] Settings screen — no subtitles under Appearance / Week starting date / Languages
- [ ] Week start screen header shows "Week starting date" in all 3 languages
- [ ] Language screen — active language on top, highlighted, no badge, no body copy

---

## Phase 3 — Water Widget Quick-Add

_New feature, low backend risk._

### 3.1 Add 💧+ button to WaterBar

- [x] Add `💧+` `Pressable` on the right side of the widget → [WaterBar.tsx](D:/GoFit/Project/src/components/WaterBar.tsx)
- [x] Remove the existing full-widget `onPress` (widget no longer tappable as a whole)
- [x] Wire button to open `WaterQuickAddSheet`

### 3.2 Build WaterQuickAddSheet component

- [x] Create `src/components/WaterQuickAddSheet.tsx`
- [x] Numeric text input for custom amount
- [x] Unit toggle: **ml** / **oz**
- [x] Quick-select chips: 100 / 200 / 250 / 500 ml (and 4 / 8 / 12 / 16 oz)
- [x] Convert oz → ml on submit (1 oz = 29.5735 ml), always store in ml
- [x] Optimistic UI: update local `water_ml` immediately, rollback on error

### 3.3 Water service

- [x] Create `src/services/dayWater.ts` with `addWaterToDay(uid, dateKey, amountMl)`
- [x] Firestore: increment `water_ml` on `users/{uid}/days/{dateKey}` using `FieldValue.increment`
- [x] Create day doc if missing (reuse existing day-doc helpers from `dayMeals.ts`)

### 3.4 i18n — water strings

- [x] Add `water.add`, `water.amount`, `water.unit.ml`, `water.unit.oz`, `water.quickAdd`, `water.save` to `en.json`, `he.json`, `ru.json`

### ✅ Phase 3 Verify

- [ ] Tap 💧+ → sheet opens
- [ ] Enter 250 ml → submit → water widget fills correctly
- [ ] Reload app → water value persisted in Firestore
- [ ] Enter amount in oz → stored correctly as ml

---

## Phase 4 — Macros Breakdown: Meal History

_Surface per-food data inside the macro detail view._

### 4.1 Extend MacroDetailScreen

- [x] Pass day's meals as a route param (or fetch from Firestore on mount) → [MacroDetailScreen.tsx](D:/GoFit/Project/src/screens/dashboard/MacroDetailScreen.tsx)
- [x] Render one row per meal: **name** (+ brand), **portion** ("150 g"), **macros** ("P 20 · F 5 · C 30")
- [x] Group rows by `mealType` (Breakfast / Lunch / Dinner / Snack)
- [x] Add empty state: "No meals logged today" (localized)

### 4.2 Extract shared MealList component

- [x] Create `src/components/MealList.tsx` (reused by MacroDetailScreen + DayReportScreen)
- [x] Refactor [DayReportScreen.tsx:95-184](D:/GoFit/Project/src/screens/dashboard/DayReportScreen.tsx) to use the new component

### ✅ Phase 4 Verify

- [ ] Log a meal → open macro detail → meal appears with correct name, portion, macros
- [ ] Totals at top of MacroDetailScreen still match the logged values
- [ ] Empty state shows when no meals logged

---

## Phase 5 — Auth & Email Verification

_Fix login bug + spam issue + auto-advance after verify._

### 5.1 Fix "only full re-open works after verifying"

- [x] In `refreshCurrentUser()`: call `user.reload()` then `user.getIdToken(true)` before reading `emailVerified` → [auth.ts](D:/GoFit/Project/src/services/auth.ts)
- [x] Return a **new object** (spread or re-fetch) so Zustand `setUser` triggers re-render
- [x] Add auto-poll every 3 s while VerifyEmailGate screen is focused → [VerifyEmailGateScreen.tsx](D:/GoFit/Project/src/screens/auth/VerifyEmailGateScreen.tsx)
- [x] Confirm `RootNavigator` re-evaluates `requiresEmailVerification()` after store update → [RootNavigator.tsx](D:/GoFit/Project/src/navigation/RootNavigator.tsx)

### 5.2 Custom sender domain (stops emails going to spam)

- [ ] **Collect sender domain from user** _(e.g., `mail.gofit.app`)_
- [ ] Firebase Console → Authentication → Templates → "Customize domain" → follow wizard
- [ ] Add DNS records at registrar: 1× TXT, 2× MX, 1× SPF (TXT), 2× DKIM (CNAME)
- [ ] Verify domain in Firebase Console after DNS propagates
- [x] Pass `actionCodeSettings` to `sendEmailVerification` in [auth.ts:34](D:/GoFit/Project/src/services/auth.ts)

### 5.3 Rewrite verification email copy

- [x] Update `auth.verifyEmailBody` in all 3 locale files — friendly tone, mention app name, tell user to check spam and mark sender as safe
- [x] Update `auth.verificationPending` — clear message that link was sent
- [x] Update `auth.verificationResent` — confirm resend happened

### ✅ Phase 5 Verify

- [ ] Sign up with fresh account → email arrives (not in spam, or spam note is clear)
- [ ] Click verification link → return to app without killing it → app auto-advances within ~5 s
- [ ] "Resend" button works and shows updated copy

---

## Phase 6 — Food Search: Fixes + Smart Search

_Highest-impact bug fixes._

### 6.1 Fix Russian (and Hebrew) search

- [x] Switch primary search to **Search-a-licious** endpoint: `https://search.openfoodfacts.org/search?q=<term>&lang=<lang>&page_size=25` → [openFoodFacts.ts](D:/GoFit/Project/src/services/openFoodFacts.ts)
- [x] Set `Accept-Language` header to user's current language
- [x] Add fallback to legacy `cgi/search.pl` if new endpoint returns 5xx
- [x] Union results with locale-specific OFF mirror (e.g., `ru.openfoodfacts.org`) for RU/HE
- [x] Keep existing `dedupeFoods` merge

### 6.2 Fix "no internet" shown when product not found

- [x] Distinguish error types in [SearchFoodScreen.tsx:84-88](D:/GoFit/Project/src/screens/meal/SearchFoodScreen.tsx):
  - Network failure (fetch threw / 5xx) → keep `t('errors.network')`
  - Empty result (`products.length === 0`) → show new `t('search.noMatch')`
- [x] Add `search.noMatch` key to `en.json` → "We couldn't find that product. Try a different name or brand."
- [x] Add `search.noMatch` to `ru.json` → "Продукт не найден. Попробуйте другое название."
- [x] Add `search.noMatch` to `he.json` → "לא נמצא מוצר. נסה שם אחר."

### 6.3 Local search index (prefix / substring / fuzzy / context)

- [x] Install `minisearch` package
- [x] Create `src/services/localFoodIndex.ts`:
  - [x] MiniSearch index over `name` + `brand` fields
  - [x] `search(query)` with `prefix: true, fuzzy: 0.2`
  - [x] `remember(food, mealType, hourOfDay)` — called on every meal log
  - [x] Persist index to AsyncStorage; reload on app start
- [x] Merge results in SearchFoodScreen: local hits first → remote OFF hits, deduped by id
- [x] Context scoring: +0.3 if food logged at same `mealType`; +0.2 if logged within ±2 hours of current time

### ✅ Phase 6 Verify

- [ ] Search "молоко" in Russian → results appear
- [ ] Search nonsense string → shows "couldn't find" message (not "no internet")
- [ ] Toggle airplane mode → search shows network error message
- [ ] Log a food → search its name prefix → it appears at the top instantly

---

## Phase 7 — Text Formatting Across Languages

_Do last — depends on new strings from earlier phases._

### 7.1 RTL / LTR layout audit

- [x] Find all hardcoded `textAlign: 'left'` → replace with `I18nManager.isRTL`-aware value
- [ ] Check CaloriesDonut title "X / Y kcal" renders correctly in Hebrew (numerals in RTL context)
- [ ] Check tab bar labels don't clip in Russian (longer strings)
- [ ] Check VerifyEmailGate buttons in all 3 languages

### 7.2 Defensive single-line labels

- [x] Add `numberOfLines={1}` + `ellipsizeMode="tail"` to all single-line tab/settings labels that could overflow

### ✅ Phase 7 Verify

- [ ] Switch to each language → walk every screen → no clipped, overlapping, or misaligned text
- [ ] Screenshot dashboard, settings, search, and auth screens in EN / RU / HE

---

## Still Needed From You

- [ ] **Sender domain** for Firebase custom email (e.g., `mail.gofit.app`) — needed for Phase 5.2
- [ ] **Confirm translations** for "Week starting date": RU "Дата начала недели" / HE "תאריך תחילת השבוע"

---

## Key Files Reference

| Area                | File                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bottom bar / FAB    | [src/components/BottomTabBar.tsx](D:/GoFit/Project/src/components/BottomTabBar.tsx)                                                                 |
| Calories widget     | [src/components/CaloriesDonut.tsx](D:/GoFit/Project/src/components/CaloriesDonut.tsx)                                                               |
| Water widget        | [src/components/WaterBar.tsx](D:/GoFit/Project/src/components/WaterBar.tsx)                                                                         |
| Settings root       | [src/screens/more/SettingsScreen.tsx](D:/GoFit/Project/src/screens/more/SettingsScreen.tsx)                                                         |
| Language screen     | [src/screens/more/LanguageScreen.tsx](D:/GoFit/Project/src/screens/more/LanguageScreen.tsx)                                                         |
| Macro detail        | [src/screens/dashboard/MacroDetailScreen.tsx](D:/GoFit/Project/src/screens/dashboard/MacroDetailScreen.tsx)                                         |
| Auth service        | [src/services/auth.ts](D:/GoFit/Project/src/services/auth.ts)                                                                                       |
| Verify email screen | [src/screens/auth/VerifyEmailGateScreen.tsx](D:/GoFit/Project/src/screens/auth/VerifyEmailGateScreen.tsx)                                           |
| Root navigator      | [src/navigation/RootNavigator.tsx](D:/GoFit/Project/src/navigation/RootNavigator.tsx)                                                               |
| Food search service | [src/services/openFoodFacts.ts](D:/GoFit/Project/src/services/openFoodFacts.ts)                                                                     |
| Search screen       | [src/screens/meal/SearchFoodScreen.tsx](D:/GoFit/Project/src/screens/meal/SearchFoodScreen.tsx)                                                     |
| Day meals service   | [src/services/dayMeals.ts](D:/GoFit/Project/src/services/dayMeals.ts)                                                                               |
| i18n files          | [src/i18n/en.json](D:/GoFit/Project/src/i18n/en.json) · [he.json](D:/GoFit/Project/src/i18n/he.json) · [ru.json](D:/GoFit/Project/src/i18n/ru.json) |
