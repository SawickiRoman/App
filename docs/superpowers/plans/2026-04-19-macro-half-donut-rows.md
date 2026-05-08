# Macro Half-Donut Rows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the combined macros half-pie with three stacked macro-specific half-donut rows that show progress toward each macro goal and still open the existing macro detail screen.

**Architecture:** Keep `MacrosHalfPie` as the dashboard-facing card component, but refactor its internals into a focused row renderer for a single macro. Pass macro target grams from `DashboardScreen` into the component and cover the behavior with a focused component test that verifies rendering and shared navigation press behavior.

**Tech Stack:** React Native, TypeScript, `react-native-svg`, Jest, `@testing-library/react-native`

---

### Task 1: Add a focused regression test for stacked macro rows

**Files:**

- Create: `src/components/__tests__/MacrosHalfPie.test.tsx`
- Check for patterns: `src/components/__tests__/CaloriesDonut.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../theme';
import { MacrosHalfPie } from '../MacrosHalfPie';

describe('MacrosHalfPie', () => {
  it('renders three macro rows with consumed and target grams and shares one press handler', () => {
    const onPress = jest.fn();

    const screen = render(
      <ThemeProvider>
        <MacrosHalfPie
          proteinGrams={64}
          fatGrams={22}
          carbsGrams={88}
          proteinTargetGrams={150}
          fatTargetGrams={70}
          carbsTargetGrams={200}
          onPress={onPress}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText('Macros')).toBeTruthy();
    expect(screen.getByText('Protein')).toBeTruthy();
    expect(screen.getByText('Fat')).toBeTruthy();
    expect(screen.getByText('Carbs')).toBeTruthy();
    expect(screen.getByText('64g / 150g')).toBeTruthy();
    expect(screen.getByText('22g / 70g')).toBeTruthy();
    expect(screen.getByText('88g / 200g')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Protein, 64g of 150g'));
    fireEvent.press(screen.getByLabelText('Fat, 22g of 70g'));
    fireEvent.press(screen.getByLabelText('Carbs, 88g of 200g'));

    expect(onPress).toHaveBeenCalledTimes(3);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --runInBand src/components/__tests__/MacrosHalfPie.test.tsx`
Expected: FAIL because `MacrosHalfPie` does not yet accept target gram props or expose the row labels and values in the new format.

- [ ] **Step 3: Write minimal implementation**

```tsx
interface MacrosHalfPieProps {
  proteinGrams: number;
  fatGrams: number;
  carbsGrams: number;
  proteinTargetGrams: number;
  fatTargetGrams: number;
  carbsTargetGrams: number;
  onPress?: () => void;
}

type MacroRow = {
  key: string;
  label: string;
  color: string;
  value: number;
  target: number;
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --runInBand src/components/__tests__/MacrosHalfPie.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/__tests__/MacrosHalfPie.test.tsx src/components/MacrosHalfPie.tsx src/screens/dashboard/DashboardScreen.tsx
git commit -m "feat: stack macro half-donut rows"
```

### Task 2: Refactor the macros card into stacked half-donut rows

**Files:**

- Modify: `src/components/MacrosHalfPie.tsx`

- [ ] **Step 1: Refactor the component into row data + row renderer**

```tsx
const macros: MacroRow[] = [
  {
    key: 'protein',
    label: t('onboarding.protein'),
    color: colors.primary,
    value: proteinGrams,
    target: proteinTargetGrams,
  },
  // fat, carbs
];
```

- [ ] **Step 2: Render one pressable row per macro**

```tsx
{
  macros.map((macro) => (
    <MacroHalfDonutRow
      key={macro.key}
      label={macro.label}
      color={macro.color}
      value={macro.value}
      target={macro.target}
      onPress={onPress}
    />
  ));
}
```

- [ ] **Step 3: Cap progress and handle zero-target state**

```tsx
const progress = target > 0 ? Math.min(value / target, 1) : 0;
const progressText = `${value}${t('common.g')} / ${target}${t('common.g')}`;
```

- [ ] **Step 4: Keep SVG rendering focused on a single macro arc**

```tsx
<Path
  d={describeArc(centerX, centerY, radiusValue, 180, 360)}
  stroke={colors.border}
  strokeWidth={strokeWidth}
  strokeLinecap="butt"
  fill="none"
/>
<Path
  d={describeArc(centerX, centerY, radiusValue, 180, 180 + 180 * progress)}
  stroke={color}
  strokeWidth={strokeWidth}
  strokeLinecap="butt"
  fill="none"
/>
```

### Task 3: Feed macro targets from the dashboard

**Files:**

- Modify: `src/screens/dashboard/DashboardScreen.tsx`

- [ ] **Step 1: Pass goal targets into `MacrosHalfPie`**

```tsx
<MacrosHalfPie
  proteinGrams={day.totals.proteinGrams}
  fatGrams={day.totals.fatGrams}
  carbsGrams={day.totals.carbsGrams}
  proteinTargetGrams={currentProfile?.goals.proteinGrams ?? 0}
  fatTargetGrams={currentProfile?.goals.fatGrams ?? 0}
  carbsTargetGrams={currentProfile?.goals.carbsGrams ?? 0}
  onPress={() => navigation.navigate('MacroDetail', { ... })}
/>
```

- [ ] **Step 2: Re-run the focused component test**

Run: `npm test -- --runInBand src/components/__tests__/MacrosHalfPie.test.tsx`
Expected: PASS

### Task 4: Run final verification for the touched scope

**Files:**

- Verify only

- [ ] **Step 1: Run the focused component tests**

Run: `npm test -- --runInBand src/components/__tests__/MacrosHalfPie.test.tsx src/components/__tests__/CaloriesDonut.test.tsx`
Expected: PASS with `0 failed`

- [ ] **Step 2: Report results with evidence**

State the exact verification command and whether it passed or failed before making any completion claim.
