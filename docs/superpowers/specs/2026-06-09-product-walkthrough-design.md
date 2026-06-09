# Product Walkthrough Design

## Goal

Add a cohesive, localized five-step product walkthrough that introduces meal logging and the most important settings once per user account.

## Approved Decisions

- Build an app-owned walkthrough coordinator and overlay instead of adding `react-native-copilot`.
- Keep the existing Add tab architecture. Step 2 highlights the four logging methods on the Add screen; it does not redesign them as a dashboard overlay.
- Persist completion per authenticated user account.
- Show `Skip` on every step.
- Advance with explicit `Next` buttons. Steps 1 and 2 navigate automatically when `Next` is pressed. Step 5 uses `Done`.
- Block interaction with the underlying app while a walkthrough tooltip is visible.

## Scope

The walkthrough contains these steps:

1. Dashboard center plus button
2. Add screen logging-method group
3. More screen My Goals row
4. More screen Reminders row
5. More screen Appearance row

The feature includes:

- per-account completion persistence
- target registration and measurement
- a root-level spotlight overlay and tooltip
- deterministic cross-tab navigation
- safe scrolling on the More screen
- English, Russian, and Hebrew copy
- focused automated tests

The feature does not:

- change the existing profile onboarding flow
- redesign the Add tab as a dashboard modal or expanding menu
- introduce `react-native-copilot`
- allow spotlight taps to activate underlying controls
- add a manual replay entry point
- synchronize walkthrough completion to Firebase

## Architecture

### Walkthrough State

Create a dedicated product-walkthrough store, separate from `useOnboardingStore`. The existing onboarding store owns the profile questionnaire draft, while the new store owns post-onboarding app education.

The walkthrough store exposes:

- the active step, or no active step
- whether completion status has been loaded for the active user
- registered target layouts keyed by walkthrough target
- actions to load status, register or clear a target, start, advance, skip, and finish

Completion uses an AsyncStorage key scoped by user ID:

```text
gofit:productWalkthrough:<uid>:complete
```

The store resets transient step and target state when the authenticated user changes. It loads the new user's completion value before deciding whether to start.

The walkthrough starts automatically only when:

- authentication and profile hydration are complete
- the user has completed profile onboarding
- the per-user walkthrough status is not complete
- the Dashboard plus-button target has registered a fresh layout

`Skip` and `Done` both persist completion immediately and dismiss the overlay. A persistence failure dismisses the current session's walkthrough to avoid trapping the user, while leaving the stored status incomplete so a later app session can retry.

### Target Registration

Create a small `WalkthroughTarget` wrapper that:

- identifies a target with a stable target ID
- receives normal React Native children
- measures its screen coordinates after layout
- registers the resulting rectangle with the coordinator
- clears its measurement when unmounted

Targets are:

```text
dashboard-add
add-methods
more-goals
more-reminders
more-appearance
```

Each measurement includes absolute screen coordinates, width, and height. Measurements must be refreshed after the owning screen becomes focused or after a scroll changes the target position.

The overlay renders a step only when the active target has a fresh registered measurement. During a cross-screen transition, the previous tooltip disappears, navigation occurs, and the next tooltip waits for the destination target.

### Overlay

Mount one `ProductWalkthroughOverlay` above the complete navigation hierarchy in `App.tsx`, inside the existing safe-area and theme providers.

The overlay:

- fills the window and blocks underlying touch interaction
- dims the screen
- uses `react-native-svg`, which is already installed, to render a transparent rounded-rectangle spotlight cutout
- positions a tooltip above or below the target based on available safe-area space
- clamps the tooltip horizontally and vertically within safe screen bounds
- forces the Step 2 tooltip above the logging-method group
- renders localized step title, body, progress, `Skip`, and `Next` or `Done`
- uses theme tokens and respects RTL layout

The target remains visually highlighted but is not directly tappable. This keeps walkthrough advancement deterministic and avoids triggering meal logging or settings actions accidentally.

## Navigation And Flow

### Step 1 To Step 2

The center Add button in `BottomTabBar` registers `dashboard-add`.

When `Next` is pressed on Step 1:

1. hide the current tooltip
2. set the active step to Step 2
3. navigate the bottom tabs to `Add`
4. wait for the Add screen to focus and register `add-methods`
5. show Step 2 above the four method cards

### Step 2 To Step 3

The source-options stack in `AddMealModalScreen` registers one grouped `add-methods` target.

When `Next` is pressed on Step 2:

1. hide the current tooltip
2. set the active step to Step 3
3. navigate the bottom tabs to `More`
4. ensure the More stack is showing `MoreHome`
5. scroll the More screen to its settings section
6. wait for `more-goals` to register a fresh measurement
7. show Step 3

### Steps 3 To 5

The Goals, Appearance, and Reminders rows register individual targets. `MoreRow` accepts an optional walkthrough target ID without changing its normal press behavior.

Before Steps 3, 4, and 5 become visible, `MoreScreen` scrolls the active row into view and refreshes its measurement. The row order remains unchanged, so the walkthrough order is independent of visual row order:

1. Goals
2. Reminders
3. Appearance

Pressing `Done` on Step 5 persists completion and dismisses the overlay.

## Copy And Localization

Add walkthrough copy to `src/i18n/en.json`, `src/i18n/ru.json`, and `src/i18n/he.json`.

English source copy:

| Step | Title                 | Body                                                                      |
| ---- | --------------------- | ------------------------------------------------------------------------- |
| 1    | Log Your Meals        | Tap here to record what you eat throughout the day.                       |
| 2    | Choose Logging Method | Log via Barcode, Voice, Manual Search, or select from your Created Meals. |
| 3    | Set Your Targets      | Update your daily calorie, macro, and fitness milestones right here.      |
| 4    | Stay Accountable      | Configure notifications so you never forget to log a meal or drink water. |
| 5    | Personalize Your View | Switch between Light and Dark mode to match your style preference.        |

Control copy includes localized `Skip`, `Next`, `Done`, and step progress such as `2 of 5`.

Translations must preserve the meaning and fit the tooltip rather than mechanically matching English word order. Hebrew tooltip layout follows RTL direction.

## Component And File Boundaries

Create:

- `src/features/productWalkthrough/productWalkthroughStore.ts`: per-user persistence and walkthrough state machine
- `src/features/productWalkthrough/ProductWalkthroughTarget.tsx`: target measurement and registration
- `src/features/productWalkthrough/ProductWalkthroughOverlay.tsx`: root spotlight and tooltip UI
- focused tests alongside the new feature modules

Modify:

- `App.tsx`: mount the root overlay
- `src/navigation/AppTabs.tsx`: expose deterministic tab navigation to the walkthrough coordinator
- `src/components/BottomTabBar.tsx`: register the center Add target
- `src/screens/meal/AddMealModalScreen.tsx`: register the grouped logging-method target
- `src/screens/more/MoreScreen.tsx`: register rows, scroll active targets into view, and refresh measurements
- `src/i18n/en.json`, `src/i18n/ru.json`, `src/i18n/he.json`: localized walkthrough copy
- existing focused tests for touched components and navigation

Do not add walkthrough state to the existing questionnaire-focused `src/store/onboardingStore.ts`.

## Error Handling

- Missing or stale target measurement: keep the overlay hidden and wait for a fresh target registration.
- Navigation delay: keep the overlay hidden until the destination screen and target are ready.
- AsyncStorage read failure: treat the walkthrough as incomplete for the current user and allow it to start.
- AsyncStorage completion-write failure: dismiss for the current session, do not report completion as persisted, and allow a future session to retry.
- User changes account during the walkthrough: dismiss immediately, clear target registrations, and load the new user's status.

## Accessibility

- Tooltip controls expose button roles and localized labels.
- Step title and body are announced together when a new step becomes visible.
- Progress text is available to screen readers.
- The dimmed underlying interface is not interactive while the overlay is active.
- Tooltip positioning respects safe areas and avoids clipping at large font sizes.

## Testing

Use test-driven development for each behavior.

Add focused tests for:

- loading and persisting per-user completion
- resetting transient state when the user changes
- start, advance, skip, and finish transitions
- waiting for target registration before showing a step
- navigation from Dashboard to Add and Add to More
- target registration for the center Add button, Add method group, and More rows
- More-screen scrolling before Steps 3–5
- localized tooltip controls and final `Done` behavior
- RTL direction and Step 2 top placement

Before claiming the walkthrough complete, run:

```powershell
npx tsc --noEmit
npx jest --runTestsByPath src\features\productWalkthrough\__tests__\productWalkthroughStore.test.ts src\features\productWalkthrough\__tests__\ProductWalkthroughOverlay.test.tsx src\components\__tests__\BottomTabBar.test.tsx src\navigation\__tests__\AppTabs.test.tsx src\screens\meal\__tests__\AddMealModalScreen.test.tsx src\screens\more\__tests__\MoreScreen.test.tsx --runInBand
```

Because the app has substantial existing uncommitted work, implementation must preserve and build on those changes rather than reverting them.
