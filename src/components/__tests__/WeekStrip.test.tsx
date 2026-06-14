import React from 'react';
import { cleanup, render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { WeekStrip } from '../WeekStrip';
import i18n from '../../i18n';
import { ThemeProvider } from '../../theme';

describe('WeekStrip', () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('en');
  });

  it('shows localized compact weekday labels in Hebrew', async () => {
    await i18n.changeLanguage('he');

    const screen = render(
      <ThemeProvider>
        <WeekStrip
          selectedDate={new Date(2026, 5, 14)}
          weekStart="sunday"
          calorieTarget={2000}
          daySummaries={[]}
          onSelectDate={jest.fn()}
        />
      </ThemeProvider>,
    );

    ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'].forEach((label) => {
      expect(screen.getByText(label)).toBeTruthy();
    });
    expect(screen.queryByText('SU')).toBeNull();
    expect(StyleSheet.flatten(screen.UNSAFE_getAllByType(View)[0].props.style)).toMatchObject({
      direction: 'rtl',
    });
  });
});
