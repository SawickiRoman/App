# Dashboard Weather Pill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dashboard header's `Day Log` button with a compact weather pill that still opens `Day Report`.

**Architecture:** Add a small presentational component for the header pill, then wire the dashboard screen to feed it weather-derived labels from existing profile data. Keep banner behavior for hot and error states while suppressing the normal mild-weather banner to avoid duplicate messaging.

**Tech Stack:** React Native, Jest, React Native Testing Library, existing GoFit theme and i18n helpers.

---

### Task 1: Add regression coverage for the new header affordance

**Files:**

- Create: `D:\GoFit\Project\src\components\__tests__\WeatherHeaderPill.test.tsx`
- Modify: `D:\GoFit\Project\__tests__\App.integration.test.tsx`

- [ ] **Step 1: Write the failing component test**
- [ ] **Step 2: Run the component test to verify it fails**
- [ ] **Step 3: Add the failing app integration assertion**
- [ ] **Step 4: Run the integration test to verify it fails**

### Task 2: Build the weather pill and wire it into the dashboard

**Files:**

- Create: `D:\GoFit\Project\src\components\WeatherHeaderPill.tsx`
- Modify: `D:\GoFit\Project\src\screens\dashboard\DashboardScreen.tsx`
- Modify: `D:\GoFit\Project\src\i18n\en.json`
- Modify: `D:\GoFit\Project\src\i18n\he.json`
- Modify: `D:\GoFit\Project\src\i18n\ru.json`

- [ ] **Step 1: Add the minimal pill component**
- [ ] **Step 2: Replace the old `Day Log` button with the pill**
- [ ] **Step 3: Derive compact weather labels from existing profile weather state**
- [ ] **Step 4: Suppress the normal mild-weather banner while preserving hot/error banners**
- [ ] **Step 5: Run targeted tests until green**

### Task 3: Verify end-to-end behavior

**Files:**

- Verify only

- [ ] **Step 1: Run the new component test**
- [ ] **Step 2: Run the app integration test**
- [ ] **Step 3: Run one additional dashboard-related smoke test if needed**
- [ ] **Step 4: Review changed files for unintended drift**
