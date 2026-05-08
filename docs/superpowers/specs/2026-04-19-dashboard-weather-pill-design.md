# Dashboard Weather Pill Design

## Goal

Replace the `Day Log` control in the Today header with a compact weather widget that matches the existing app theme and only displays the current OpenWeather result for the user's location.

## Scope

- Update the top-right header control on the dashboard screen.
- Use cached current-day profile weather when available; otherwise request the current location and fetch weather via the existing OpenWeather callable.
- Remove the previous `DayReport` interaction from the header control.
- Avoid redundant weather copy in the header and banner when normal mild weather is already visible in the widget.

## UI Direction

- Use the compact "Option A" pill layout.
- Keep the current header structure: large `Today` title on the left, compact secondary control on the right.
- The pill should use existing `surface`, `border`, `textPrimary`, `textSecondary`, and accent colors from the theme tokens.
- The pill should show:
  - a small status dot
  - current temperature such as `22°C` when today’s weather is available
  - the OpenWeather location name, with `Current area` as the fallback
- If today’s weather is not available yet, show a compact fallback state inside the pill instead of removing the control.

## Behavior

- The weather pill is display-only and must not navigate to `DayReport` or any other screen.
- Mild weather should no longer also render the generic weather banner, because the header pill already communicates that state.
- Hot weather should still keep the hydration bonus banner because it affects goals.
- Permission-denied and unavailable states should still surface via the existing banner copy.

## Testing

- Add a focused component test for the new weather pill rendering and display-only behavior.
- Add an app integration regression test that verifies:
  - the old `Day Log` text is gone
  - the weather pill renders temperature text
  - the pill does not expose a button or daily-report action
