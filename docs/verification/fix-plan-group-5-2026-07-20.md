# Fix Plan — Group 5 Verification Manifest

Date: 2026-07-20

## Automated evidence

| Area | Command/result | Status |
| --- | --- | --- |
| 5A auth, splash, nickname, onboarding unit coverage | 4 suites, 17 tests | Pass |
| 5A app integration | `__tests__/App.integration.test.tsx` timed out after 64 seconds without Jest output | Blocked |
| 5B food search and speech | 7 suites, 89 tests | Pass |
| Speech acceptance gate | 3 suites, 60 tests | Pass |
| 5C modal, Daily Menu, Goals, More, Connections, Barcode | 7 suites, 53 tests | Pass |
| 5C supplementary premade and MoreStack coverage | 3 suites, 5 tests | Pass |
| Expo public and prebuild config | both commands exited 0 | Pass |
| TypeScript | `DailyMenuScreen.tsx:446` TS2322 | Failed |
| Git data safety | no staged files or prohibited tracked paths; `store-screenshots/` remains untracked | Pass with untracked-artifact follow-up |

## Production defects returned to their owning groups

1. `src/screens/dailyMenu/DailyMenuScreen.tsx:446` captures nullable `registerMeal` inside `settleRegistration`, then assigns it to a `DailyMenuMeal` field. Capture the already-validated non-null meal before the nested callback or otherwise preserve the non-null invariant.
2. `src/screens/more/MoreScreen.tsx` assigns the destructive confirm-dialog role to Logout and Sign out all devices. The plan requires a primary/default role for those actions; only Delete account should be destructive.

## Manual verification still required

- Android cold start and production splash transition.
- Android keyboard-safe nickname/password behavior in en, ru, and he, including RTL.
- Android system Back/edge gesture for sheets and dialogs.
- Email auth and Google Sign-In using the configured build profile.
- Play-distributed build App Check shown as `VALID` (not a sideloaded APK).

Group 5 remains open until the two production defects, the App integration timeout, and the required device/Play scenarios are resolved and rerun.
