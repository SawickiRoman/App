# Product Walkthrough Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a localized five-step, per-account product walkthrough across Dashboard, Add, and More.

**Architecture:** A dedicated Zustand coordinator owns persistence, active step, and measured target rectangles. A root overlay renders only when the active target exists, while `AppTabs` and `MoreScreen` react declaratively to the active step to navigate and scroll.

**Tech Stack:** React Native, Expo, TypeScript, Zustand, AsyncStorage, React Navigation, react-native-svg, Jest, Testing Library

---

### Task 1: Walkthrough State And Persistence

**Files:**

- Create: `src/features/productWalkthrough/productWalkthroughStore.ts`
- Create: `src/features/productWalkthrough/__tests__/productWalkthroughStore.test.ts`

- [ ] Write failing tests for per-user loading, automatic start readiness, advance, skip, finish, and account switching.
- [ ] Run the store test and confirm failures are caused by the missing feature module.
- [ ] Implement the typed five-step state machine, per-user AsyncStorage key, target registry, and completion actions.
- [ ] Run the store test and confirm it passes.

### Task 2: Target Measurement And Root Overlay

**Files:**

- Create: `src/features/productWalkthrough/ProductWalkthroughTarget.tsx`
- Create: `src/features/productWalkthrough/ProductWalkthroughOverlay.tsx`
- Create: `src/features/productWalkthrough/__tests__/ProductWalkthroughOverlay.test.tsx`
- Modify: `App.tsx`

- [ ] Write failing overlay tests for hidden-without-target, localized controls, advance, skip, final Done, and Step 2 top placement.
- [ ] Run the overlay test and confirm expected failures.
- [ ] Implement target measurement, SVG spotlight, safe tooltip positioning, RTL layout, and root mounting.
- [ ] Run the overlay test and confirm it passes.

### Task 3: Cross-Tab Navigation And Dashboard/Add Targets

**Files:**

- Modify: `src/navigation/AppTabs.tsx`
- Modify: `src/navigation/__tests__/AppTabs.test.tsx`
- Modify: `src/components/BottomTabBar.tsx`
- Modify: `src/components/__tests__/BottomTabBar.test.tsx`
- Modify: `src/screens/meal/AddMealModalScreen.tsx`
- Modify: `src/screens/meal/__tests__/AddMealModalScreen.test.tsx`

- [ ] Write failing tests for active-step tab navigation and target registration surfaces.
- [ ] Run the focused tests and confirm expected failures.
- [ ] Make `AppTabs` react to destination steps and wrap the plus button and Add source group in measured targets.
- [ ] Run the focused tests and confirm they pass.

### Task 4: More Targets And Scrolling

**Files:**

- Modify: `src/screens/more/MoreScreen.tsx`
- Modify: `src/screens/more/__tests__/MoreScreen.test.tsx`

- [ ] Write failing tests that Goals, Reminders, and Appearance register as walkthrough targets.
- [ ] Run the More screen test and confirm expected failures.
- [ ] Add optional row target IDs, scroll the active target into view, and refresh measurement after scroll.
- [ ] Run the More screen test and confirm it passes.

### Task 5: Localization And Verification

**Files:**

- Modify: `src/i18n/en.json`
- Modify: `src/i18n/ru.json`
- Modify: `src/i18n/he.json`

- [ ] Add localized walkthrough copy and controls in all supported languages.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run the focused walkthrough and integration Jest suite from the design spec.
- [ ] Inspect `git diff --check`, `git status --short`, and staged-file safety before reporting completion.
