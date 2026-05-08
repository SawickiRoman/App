# More Tab Settings Flattening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the separate `Settings` menu from the More tab and let `Theme`, `Week Start`, and `Language` open their picker modals directly from the main More list while keeping `Reminders` only once.

**Architecture:** Move the picker state and settings persistence from `SettingsScreen` into `MoreScreen`, then flatten the list structure so each configurable option is a first-class More row. Retire the `Settings` stack route and its dedicated test coverage once the new More-screen behavior is covered.

**Tech Stack:** React Native, React Navigation native stack, Zustand auth store, Jest, React Native Testing Library, existing GoFit theme and settings services.

---

### Task 1: Add regression coverage for flattened settings behavior

**Files:**

- Create: `D:\GoFit\Project\src\screens\more\__tests__\MoreScreen.test.tsx`
- Delete: `D:\GoFit\Project\src\screens\more\__tests__\SettingsScreen.test.tsx`

- [ ] **Step 1: Write a failing More-screen test that asserts the `Settings` row is absent and the direct settings rows are present**
- [ ] **Step 2: Run the More-screen test to verify it fails for the missing direct rows**
- [ ] **Step 3: Extend the same test file to assert that pressing `Theme`, `Week Start`, and `Language` opens in-place modal options without navigation**
- [ ] **Step 4: Run the More-screen test again to verify it still fails for the expected missing behavior**

### Task 2: Move picker behavior into MoreScreen and flatten the list

**Files:**

- Modify: `D:\GoFit\Project\src\screens\more\MoreScreen.tsx`
- Modify: `D:\GoFit\Project\src\components\SettingsPickerModal.tsx` (only if existing props need adjustment)
- Modify: `D:\GoFit\Project\src\i18n\en.json`
- Modify: `D:\GoFit\Project\src\i18n\he.json`
- Modify: `D:\GoFit\Project\src\i18n\ru.json`

- [ ] **Step 1: Add local picker state and `updateUserSettings` persistence to `MoreScreen`**
- [ ] **Step 2: Replace the single `Settings` summary row with `Theme`, `Week Start`, and `Language` rows that display current values**
- [ ] **Step 3: Keep `Reminders` as a single More-list row and preserve the existing routes for the other More actions**
- [ ] **Step 4: Render the existing picker modal directly from `MoreScreen` and disable row actions while a save is in progress**
- [ ] **Step 5: Run the More-screen test until it passes**

### Task 3: Retire the old Settings route and clean up dead coverage

**Files:**

- Modify: `D:\GoFit\Project\src\navigation\MoreStack.tsx`
- Delete: `D:\GoFit\Project\src\screens\more\SettingsScreen.tsx`
- Delete: `D:\GoFit\Project\src\screens\more\__tests__\SettingsScreen.test.tsx`

- [ ] **Step 1: Remove the `Settings` route from the More stack**
- [ ] **Step 2: Delete the unused `SettingsScreen` and its obsolete test file**
- [ ] **Step 3: Run targeted More/navigation tests to confirm there is no remaining dependency on the removed route**

### Task 4: Verify the flattened More tab end to end

**Files:**

- Verify only

- [ ] **Step 1: Run `npm test -- src/screens/more/__tests__/MoreScreen.test.tsx --runInBand`**
- [ ] **Step 2: Run `npm test -- src/screens/more/__tests__ --runInBand`**
- [ ] **Step 3: Run one broader navigation or app test if the More stack changed behavior**
- [ ] **Step 4: Review the diff for unintended UI or routing drift before reporting back**
