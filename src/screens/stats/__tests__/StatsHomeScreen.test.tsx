import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { spacing } from '../../../theme/tokens';
import { useAuthStore } from '../../../store/authStore';
import {
  getActiveCalorieSeries,
  getCalorieSeries,
  getStatsDateRange,
  getWeightSeries,
} from '../../../services/stats';
import { StatsHomeScreen } from '../StatsHomeScreen';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('../../../components/charts/LineChart', () => ({
  LineChart: () => null,
}));

jest.mock('../../../components/charts/BarChart', () => ({
  BarChart: () => null,
}));

jest.mock('../../../services/stats', () => ({
  __esModule: true,
  getCalorieSeries: jest.fn(),
  getActiveCalorieSeries: jest.fn(),
  getStatsDateRange: jest.fn(),
  getWeightSeries: jest.fn(),
}));

const mockGetStatsDateRange = getStatsDateRange as jest.Mock;
const mockGetWeightSeries = getWeightSeries as jest.Mock;
const mockGetCalorieSeries = getCalorieSeries as jest.Mock;
const mockGetActiveCalorieSeries = getActiveCalorieSeries as jest.Mock;

function seedAuthStore() {
  act(() => {
    useAuthStore.setState({
      user: { uid: 'uid-1' } as never,
      isHydrating: false,
    });
  });
}

describe('StatsHomeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    seedAuthStore();
    mockGetStatsDateRange.mockReturnValue({
      fromDate: '2026-04-17',
      toDate: '2026-04-23',
    });
    mockGetWeightSeries.mockResolvedValue([
      { date: '2026-04-20', value: 82.3 },
      { date: '2026-04-22', value: 81.9 },
    ]);
    mockGetCalorieSeries.mockResolvedValue([
      { date: '2026-04-17', value: 1800 },
      { date: '2026-04-18', value: 0 },
      { date: '2026-04-19', value: 2100 },
      { date: '2026-04-20', value: 2000 },
      { date: '2026-04-21', value: 1900 },
      { date: '2026-04-22', value: 2050 },
      { date: '2026-04-23', value: 2150 },
    ]);
    mockGetActiveCalorieSeries.mockResolvedValue([
      { date: '2026-04-17', value: 320 },
      { date: '2026-04-18', value: 0 },
      { date: '2026-04-19', value: 410 },
      { date: '2026-04-20', value: 500 },
      { date: '2026-04-21', value: 0 },
      { date: '2026-04-22', value: 455 },
      { date: '2026-04-23', value: 525 },
    ]);
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
    });
  });

  it('renders the two 7-day chart cards with summary labels and sparse-data guidance', async () => {
    const navigation = { navigate: jest.fn() };

    const screen = render(
      <ThemeProvider>
        <StatsHomeScreen
          navigation={navigation as never}
          route={{ key: 'StatsHome', name: 'StatsHome' }}
        />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Weight')).toBeTruthy();
    });

    expect(screen.queryByText('>')).toBeNull();
    expect(screen.getByText('Calories per day')).toBeTruthy();
    expect(screen.getByText('Calories burned')).toBeTruthy();
    expect(screen.getAllByText('Current').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Average').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Add more days to unlock a stronger trend.').length).toBeGreaterThan(
      0,
    );
    expect(mockGetWeightSeries).toHaveBeenCalledWith('uid-1', '2026-04-17', '2026-04-23');
    expect(mockGetCalorieSeries).toHaveBeenCalledWith('uid-1', '2026-04-17', '2026-04-23');
    expect(mockGetActiveCalorieSeries).toHaveBeenCalledWith('uid-1', '2026-04-17', '2026-04-23');
    fireEvent.press(screen.getByText('Weight'));
    expect(navigation.navigate).toHaveBeenCalledWith('WeightHistory');
    fireEvent.press(screen.getByText('Calories per day'));
    expect(navigation.navigate).toHaveBeenCalledWith('CaloriesHistory');
    fireEvent.press(screen.getByText('Calories burned'));
    expect(navigation.navigate).toHaveBeenCalledWith('CaloriesBurnedHistory');
  });

  it('still renders calorie stats when the weight stats read is denied', async () => {
    const navigation = { navigate: jest.fn() };
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetWeightSeries.mockRejectedValueOnce(new Error('Missing or insufficient permissions.'));

    try {
      const screen = render(
        <ThemeProvider>
          <StatsHomeScreen
            navigation={navigation as never}
            route={{ key: 'StatsHome', name: 'StatsHome' }}
          />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(screen.getByText('Calories per day')).toBeTruthy();
      });

      expect(screen.getByText('Weight')).toBeTruthy();
      expect(screen.queryByText('Something went wrong')).toBeNull();
      expect(screen.getByText('No weight entries yet')).toBeTruthy();
      expect(screen.getByText('2150 kcal')).toBeTruthy();
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        '[StatsHomeScreen] Failed to load weight stats:',
        expect.any(Error),
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
