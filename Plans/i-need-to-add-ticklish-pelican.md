# GoFit — Weight, Offline Cache, Health Connections & Stats

## Context

Add four new feature areas to the existing GoFit RN/Expo app:

1. **Weekly weight tracking** — Monday-prompted weigh-ins, with auto-fill from connected health apps when available.
2. **Offline daily cache** — current day's data (meals, water, totals) usable without internet, no extra server round-trips.
3. **Connections tab** — new bottom-tab where the user adds health apps (Health Connect on Android, Huawei Health on HMS) and pulls **burned calories, steps, sleep quality**.
4. **Stats tab** — new bottom-tab with weight and calories graphs (default 7-day window ending today; tap → full history with period picker).

**Cost constraint:** every dependency is free / open-source. Huawei Developer registration is free. Scope is Android + Huawei only — no iOS work in this plan.

**Decisions confirmed with user:**

- Android: single "Health Connect" tile (Mi Fit, Google Fit, Samsung etc. all sync through it).
- Huawei: Health Kit via `@hmscore/react-native-hms-health` (HMS Core devices, AppGallery distribution).
- Weight prompt: fixed weekday (every Monday) via `expo-notifications` already installed.
- Layout: 5 bottom tabs — Dashboard / Stats / Add / Connections / More.

---

## Tab layout change

`src/navigation/AppTabs.tsx` — add `Stats` and `Connections` to `AppTabsParamList` and `<Tab.Screen>` list.
`src/components/BottomTabBar.tsx` — add two icons in `TAB_ICONS`. Order: Dashboard, Stats, Add (FAB center), Connections, More.

---

## Piece 1 — Weight tracking (weekly prompt + history)

New Firestore subcollection `users/{uid}/weights/{YYYY-MM-DD}` with `{ weightKg: number, source: 'manual'|'health_connect'|'huawei_health', createdAt: Timestamp }`. Single doc per day; latest entry wins.

**Files to create:**

- `src/services/weights.ts` — `addWeightEntry`, `subscribeWeightHistory(uid, fromDate, toDate)`, `getLatestWeight`. AsyncStorage cache prefix `gofit:weights:`. Pattern mirrors `src/services/profile.ts:1`.
- `src/screens/weight/WeightPromptModalScreen.tsx` — modal launched from notification or banner, single number input + unit toggle, "Use value from connected app" button when a health provider is connected.
- `src/services/weightReminders.ts` — schedules a recurring Monday 09:00 local notification via `expo-notifications` (already installed; pattern from existing water reminders in `src/services/`).

**Files to modify:**

- `src/types/firestore.ts:1` — add `WeightEntryDoc` type.
- `src/services/profile.ts:1` — when weight entry saved, also patch `UserProfileCurrentDoc.weightKg` and `lastWeighInAt`; reuse `patchUserProfileCache`.
- `src/screens/dashboard/DashboardScreen.tsx:1` — replace existing 7-day `shouldShowWeighInNudge` banner with link that opens `WeightPromptModalScreen`.
- `src/screens/more/MoreScreen.tsx:1` — add toggle "Weekly Monday weigh-in reminder" wired to `weightReminders.ts`.
- `src/i18n/en.json`, `ru.json`, `he.json` — `weight.*` keys.

**Checkboxes:**

- [x] 1.1 Add `WeightEntryDoc` type to `src/types/firestore.ts`
- [x] 1.2 Create `src/services/weights.ts` with CRUD + AsyncStorage cache + Firestore subscription (TDD — tests in `src/services/__tests__/weights.test.ts`)
- [x] 1.3 Create `src/services/weightReminders.ts` (Monday 09:00 schedule, cancel, isEnabled)
- [x] 1.4 Build `WeightPromptModalScreen` with manual input + "import from connected app" button
- [x] 1.5 Add modal route to `RootNavigator.tsx` and trigger from notification tap
- [x] 1.6 Replace `DashboardScreen` weigh-in banner with new prompt entry point
- [x] 1.7 Add reminder toggle row in `MoreScreen`
- [x] 1.8 Add i18n strings (en, ru, he) and verify RTL

---

## Piece 2 — Offline daily cache

Firestore offline persistence is already enabled (Session 5). What's missing is a **read-through AsyncStorage cache for the current day** so the dashboard renders instantly from disk on app launch even before Firestore hydrates, and stays usable when offline for the full day. Writes still go through Firestore (its built-in offline queue handles retry).

**Files to modify:**

- `src/services/dashboard.ts` (or wherever day-meal subscription lives) — wrap the day-snapshot listener so every fresh snapshot writes to AsyncStorage key `gofit:day:{uid}:{YYYY-MM-DD}`; on subscribe, emit cached value first if present (cache-first → live).
- `src/services/dayMeals.ts:1`, `src/services/dayWater.ts` — same pattern: persist the latest known totals & meals array to AsyncStorage; reads return cache instantly while listener catches up.
- New helper `src/services/offlineCache.ts` — typed get/set/invalidate keyed by uid+date, with a 7-day TTL sweep on app launch (prevents AsyncStorage bloat).

**Checkboxes:**

- [x] 2.1 Create `src/services/offlineCache.ts` helper + tests
- [x] 2.2 Wire dashboard day-snapshot listener through cache (cache-first emit)
- [x] 2.3 Wire dayMeals + dayWater writes to refresh cache on success
- [x] 2.4 Add 7-day cache cleanup on app start in `RootNavigator.tsx`
- [ ] 2.5 Manual offline test: airplane mode → relaunch → dashboard renders today's data (blocked: no ADB device/emulator attached on 2026-04-23; `adb devices` returned an empty device list)

---

## Piece 3 — Connections tab (health apps)

New tab with two screens: list ("Add your app") and per-provider detail/permissions.

**Free libraries:**

- Android: `react-native-health-connect` (MIT) — covers steps, active energy burned, sleep sessions. Requires custom dev client (you already build APKs via EAS, so no Expo Go limitation).
- Huawei: `@hmscore/react-native-hms-health` (Apache 2.0) — requires HMS Core on device + free Huawei Developer registration; ships via AppGallery only.

**Architecture:**

- `src/services/health/` directory with one adapter per provider implementing a common `HealthProvider` interface: `requestPermissions()`, `isConnected()`, `disconnect()`, `getStepsForRange(from, to)`, `getActiveCaloriesForRange(...)`, `getSleepForRange(...)`, `getLatestWeight()`.
- `src/services/health/index.ts` exports `getAvailableProviders()` based on `Platform.OS` and feature detection.
- Pulled data is normalized and stored in Firestore subcollection `users/{uid}/healthSamples/{YYYY-MM-DD}` with `{ steps, activeKcal, sleepMinutes, sleepQuality, source }`. Sleep quality derived from sleep stages when available; otherwise total sleep duration bucketed to poor/fair/good.

**Files to create:**

- `src/screens/connections/ConnectionsListScreen.tsx` — list of provider tiles (connected vs not). Empty state: "Add your app".
- `src/screens/connections/ConnectionDetailScreen.tsx` — permissions request, last-sync timestamp, manual "Sync now" button, disconnect.
- `src/navigation/ConnectionsStack.tsx`
- `src/services/health/types.ts`, `healthConnect.ts`, `huaweiHealth.ts`, `index.ts`
- `src/services/healthSamples.ts` — Firestore write/subscribe for normalized samples.
- `src/types/firestore.ts` additions: `HealthSampleDoc`, `ConnectedProvider`.

**Files to modify:**

- `app.config.ts` — declare Android `health.READ_*` permissions and Huawei AppGallery config.
- `package.json` — add the two libraries.
- `RootNavigator.tsx` — register ConnectionsStack.
- After successful sync, a background task (`expo-background-fetch` already free) refreshes today's samples once per hour while app is foregrounded; defer true background sync to later.

**Checkboxes:**

- [x] 3.1 Define `HealthProvider` interface and types (`src/services/health/types.ts`)
- [x] 3.2 Add `react-native-health-connect` + `@hmscore/react-native-hms-health` to `package.json`; declare Android + Huawei permissions in `app.config.ts`
- [x] 3.3 Implement `healthConnect.ts` adapter (Android)
- [x] 3.4 Implement `huaweiHealth.ts` adapter (HMS) — gated behind device check; tile shows "Requires Huawei device" elsewhere
- [x] 3.5 Create `healthSamples.ts` Firestore service + cache + tests
- [x] 3.6 Build `ConnectionsListScreen` with provider tiles + add-app empty state
- [x] 3.7 Build `ConnectionDetailScreen` with permission flow, sync, disconnect
- [x] 3.8 Add `ConnectionsStack` and wire to `AppTabs`
- [x] 3.9 Add hourly foreground sync hook in `RootNavigator.tsx`
- [x] 3.10 Surface burned-calories on Dashboard (subtract from net target — formula implemented as `base target + activeKcal`)
- [x] 3.11 Add i18n strings + RTL check
- [ ] 3.12 Smoke test: build APK via EAS, install on real Android device with Mi Fit + Health Connect (blocked: no ADB device/emulator attached on 2026-04-23; `adb devices` returned an empty device list. Local release APK build via `android/gradlew.bat --no-daemon assembleRelease` passed.)

---

## Piece 4 — Stats tab (graphs)

Two graphs initially: **Weight** and **Calories per day**. Default view: bar/line chart of last 7 days ending today. Tap chart → full-history screen with period picker (7d / 30d / 90d / 1y / All).

**Charting:** `victory-native` v41 is already installed but unused (per package.json). Use it instead of hand-rolling SVG charts to save time. Falls back to existing `react-native-svg` for simple sparklines if Victory turns out to be heavy.

**Files to create:**

- `src/screens/stats/StatsHomeScreen.tsx` — two cards (Weight, Calories), each a 7-day mini chart with current/avg labels.
- `src/screens/stats/WeightHistoryScreen.tsx` — full history + period picker.
- `src/screens/stats/CaloriesHistoryScreen.tsx` — full history + period picker.
- `src/components/charts/LineChart.tsx`, `BarChart.tsx` — thin wrappers around Victory with theme tokens.
- `src/navigation/StatsStack.tsx`
- `src/services/stats.ts` — aggregations: `getWeightSeries(uid, fromDate, toDate)` reads from `users/{uid}/weights/`; `getCalorieSeries(uid, fromDate, toDate)` reads from `users/{uid}/days/` totals.

**Files to modify:**

- `AppTabs.tsx` and `BottomTabBar.tsx` — register Stats tab + icon.
- `src/i18n/*.json` — `stats.*` keys.

**Checkboxes:**

- [x] 4.1 Create `src/services/stats.ts` with weight + calorie series aggregators (TDD)
- [x] 4.2 Build `LineChart` + `BarChart` wrappers around victory-native
- [x] 4.3 Build `StatsHomeScreen` with two 7-day cards
- [x] 4.4 Build `WeightHistoryScreen` with period picker (7d/30d/90d/1y/All)
- [x] 4.5 Build `CaloriesHistoryScreen` with period picker
- [x] 4.6 Create `StatsStack` and register tab
- [x] 4.7 Add i18n strings + RTL check
- [x] 4.8 Empty-state UI for users with <7 days of data

---

## Beads task structure

Create one epic per piece, sub-tasks mirror the checkboxes above.

```
bd create -t epic "Weight tracking (weekly prompt + history)"
bd create -t epic "Offline daily cache for dashboard"
bd create -t epic "Health-app connections tab (Health Connect + Huawei)"
bd create -t epic "Stats tab with weight & calorie graphs"
```

Sub-tasks created from each piece's checkbox list, with `--type parent-child` to its epic. Within Piece 3, tasks 3.3 and 3.4 are independent — can dispatch parallel agents. Otherwise mostly sequential.

Recommended order across pieces: **2 → 1 → 4 → 3** (cache first so everything else benefits; weight before stats so the stats tab has data to show; connections last because it has the most external moving parts).

---

## Critical files reference

| File                                 | Purpose                                                      |
| ------------------------------------ | ------------------------------------------------------------ |
| `src/navigation/AppTabs.tsx`         | Bottom-tab registry — modify for both new tabs               |
| `src/components/BottomTabBar.tsx:1`  | Tab icon map — add two icons                                 |
| `src/navigation/RootNavigator.tsx:1` | Modal routes, app-launch hooks                               |
| `src/types/firestore.ts:1`           | Add `WeightEntryDoc`, `HealthSampleDoc`, `ConnectedProvider` |
| `src/services/profile.ts:1`          | Existing AsyncStorage cache pattern to mirror                |
| `src/services/dayMeals.ts:1`         | Cache wrapping target                                        |
| `src/theme/tokens.ts:1`              | Colors + spacing for new screens/charts                      |
| `src/i18n/{en,ru,he}.json`           | All new strings                                              |
| `app.config.ts`                      | Android + Huawei permissions for health libs                 |

---

## Verification plan

After each piece:

- **Piece 1:** unit tests for `weights.ts` and `weightReminders.ts`. Manual: trigger Monday notification on a test device by setting system date, confirm modal opens and writes weight + updates profile.
- **Piece 2:** unit tests for `offlineCache.ts`. Manual: enable airplane mode, kill app, relaunch — dashboard should render today's data from cache within 1s. Re-enable network, verify writes flush.
- **Piece 3:** unit tests per adapter (mock the native module). Manual: install dev-client APK on real Android with Health Connect installed; grant permissions; verify steps + active calories + sleep land in Firestore. Huawei testing requires HMS hardware.
- **Piece 4:** unit tests for `stats.ts` aggregators. Manual: seed Firestore with 30 days of fake weight + day totals via a one-off script; open Stats tab; tap chart → confirm period picker works for 7d/30d/All.

End-to-end gate before closing epics: `npm test` green, EAS preview APK installs and all four pieces are usable.
