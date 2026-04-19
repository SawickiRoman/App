# Macro Half-Donut Rows Design

## Goal

Replace the current combined macros half-pie with three separate half-donut rows stacked vertically so each macro shows progress toward its own daily goal.

## Scope

- Update the dashboard macros card only.
- Keep the existing `MacroDetail` navigation target.
- Preserve the current macro colors and theme tokens.
- Show both consumed grams and target grams for protein, fat, and carbs.
- Do not change macro calculation logic, Firestore data shape, or the detail screen payload.

## UI Direction

- Keep a single `Macros` card on the dashboard, but render three distinct tappable rows inside it.
- Each row should contain:
  - one half-donut progress indicator for a single macro
  - the macro label
  - the current grams value
  - the target grams value, formatted as progress copy such as `64g / 150g`
- Stack the rows vertically with consistent spacing so they read as three separate visual units.
- Use the existing macro palette:
  - protein: `colors.primary`
  - fat: `colors.tertiary`
  - carbs: `colors.secondary`
- Use a neutral track based on the current border color so unfilled progress remains visible in both light and dark themes.

## Component Structure

- Refactor `src/components/MacrosHalfPie.tsx` into a parent macros card plus a reusable internal `MacroHalfDonutRow` subcomponent.
- The parent component should remain responsible for:
  - card title
  - assembling protein, fat, and carbs data
  - passing the shared press handler to each row
- The row subcomponent should own:
  - half-donut arc rendering
  - row-level label and value layout
  - progress percentage calculation for a single macro

## Data Flow

- Extend the dashboard usage of `MacrosHalfPie` so it receives the current profile macro targets:
  - `proteinTargetGrams`
  - `fatTargetGrams`
  - `carbsTargetGrams`
- Pull those values from `currentProfile?.goals` in `DashboardScreen`, matching how calorie and water targets are already sourced.
- Keep `MacroDetail` navigation unchanged and continue to pass the day totals only.

## Behavior

- Each row should be its own pressable surface, but all rows should navigate to the same existing `MacroDetail` screen.
- Progress fill should be `current / target`, capped at `1`.
- If a target is `0` or missing, render an empty track instead of attempting to divide by zero.
- If a consumed value exceeds the target, keep the arc visually full and continue to show the real consumed and target grams in text.
- Accessibility labels should identify both the macro and the progress values so screen readers can distinguish the rows.

## Testing

- Add or update a focused component test that verifies:
  - all three macro rows render
  - each row shows the expected consumed and target gram copy
  - pressing any row calls the shared press handler
- Keep testing scope focused on rendered content and interaction rather than SVG path internals.
