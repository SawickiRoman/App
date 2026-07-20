import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { useAuthStore } from '../../../store/authStore';
import {
  getActiveCalorieSeries,
  getCalorieDayHistory,
  getCalorieSeries,
  getStatsDateRange,
  getWeightSeries,
} from '../../../services/stats';
import { CaloriesHistoryScreen } from '../CaloriesHistoryScreen';
import { CaloriesBurnedHistoryScreen } from '../CaloriesBurnedHistoryScreen';
import { WeightHistoryScreen } from '../WeightHistoryScreen';

const mockLineChart = jest.fn((_props: unknown) => null);
const mockBarChart = jest.fn((_props: unknown) => null);

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('../../../components/charts/LineChart', () => ({
  LineChart: (props: unknown) => mockLineChart(props),
}));

jest.mock('../../../components/charts/BarChart', () => ({
  BarChart: (props: unknown) => mockBarChart(props),
}));

jest.mock('../../../services/stats', () => ({
  __esModule: true,
  getCalorieSeries: jest.fn(),
  getCalorieDayHistory: jest.fn(),
  getActiveCalorieSeries: jest.fn(),
  getStatsDateRange: jest.fn(),
  getWeightSeries: jest.fn(),
}));

const mockGetStatsDateRange = getStatsDateRange as jest.Mock;
const mockGetWeightSeries = getWeightSeries as jest.Mock;
const mockGetCalorieSeries = getCalorieSeries as jest.Mock;
const mockGetCalorieDayHistory = getCalorieDayHistory as jest.Mock;
const mockGetActiveCalorieSeries = getActiveCalorieSeries as jest.Mock;

function seedAuthStore() {
  act(() => {
    useAuthStore.setState({
      user: { uid: 'uid-1' } as never,
      isHydrating: false,
    });
  });
}

describe('Stats history screens', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    seedAuthStore();
    mockGetStatsDateRange.mockReturnValue({
      fromDate: '2026-04-17',
      toDate: '2026-04-23',
    });
    mockGetWeightSeries.mockResolvedValue([{ date: '2026-04-23', value: 82.3 }]);
    mockGetCalorieSeries.mockResolvedValue([{ date: '2026-04-23', value: 2100 }]);
    mockGetCalorieDayHistory.mockResolvedValue([
      {
        date: '2026-04-23',
        calories: 2100,
        meals: [
          {
            id: 'dinner-1',
            name: 'Salmon and vegetables',
            mealType: 'dinner',
            calories: 710,
            proteinGrams: 50,
            fatGrams: 30,
            carbsGrams: 20,
            grams: 400,
            createdAt: '2026-04-23T18:30:00.000Z',
            source: 'curated_food',
          },
        ],
      },
      {
        date: '2026-04-22',
        calories: 1800,
        meals: [],
      },
    ]);
    mockGetActiveCalorieSeries.mockResolvedValue([{ date: '2026-04-23', value: 430 }]);
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
    });
  });

  it('loads weight history with the 7-day period by default', async () => {
    render(
      <ThemeProvider>
        <WeightHistoryScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(mockGetStatsDateRange).toHaveBeenCalledWith('7d');
    });
    expect(mockGetWeightSeries).toHaveBeenCalledWith('uid-1', '2026-04-17', '2026-04-23');
  });

  it('renders the weight history chart without tap value details', async () => {
    render(
      <ThemeProvider>
        <WeightHistoryScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(mockLineChart).toHaveBeenCalledWith(
        expect.objectContaining({
          interactive: false,
          showValueLabels: true,
        }),
      );
    });
  });

  it('loads calorie history with the 7-day period by default', async () => {
    render(
      <ThemeProvider>
        <CaloriesHistoryScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(mockGetStatsDateRange).toHaveBeenCalledWith('7d');
    });
    expect(mockGetCalorieSeries).toHaveBeenCalledWith('uid-1', '2026-04-17', '2026-04-23');
    expect(mockGetCalorieDayHistory).toHaveBeenCalledWith('uid-1', '2026-04-17', '2026-04-23');
  });

  it('renders calorie history without tap details and with 7-day value labels', async () => {
    render(
      <ThemeProvider>
        <CaloriesHistoryScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(mockBarChart).toHaveBeenCalledWith(
        expect.objectContaining({
          interactive: false,
          showValueLabels: true,
        }),
      );
    });
  });

  it('hides history chart value labels outside the 7-day period', async () => {
    const screen = render(
      <ThemeProvider>
        <WeightHistoryScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(mockLineChart).toHaveBeenCalledWith(
        expect.objectContaining({ showValueLabels: true }),
      );
    });

    fireEvent.press(screen.getByText('30d'));

    await waitFor(() => {
      expect(mockLineChart).toHaveBeenLastCalledWith(
        expect.objectContaining({ showValueLabels: false }),
      );
    });
  });

  it('expands one logged calorie day at a time below the graph', async () => {
    const screen = render(
      <ThemeProvider>
        <CaloriesHistoryScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Apr 23, 2026')).toBeTruthy();
    });

    expect(screen.queryByText('Salmon and vegetables')).toBeNull();
    fireEvent.press(screen.getByText('Apr 23, 2026'));
    expect(screen.getByText('Salmon and vegetables')).toBeTruthy();
    expect(screen.getByText('710 kcal')).toBeTruthy();

    fireEvent.press(screen.getByText('Apr 22, 2026'));
    expect(screen.queryByText('Salmon and vegetables')).toBeNull();
  });

  it('loads and renders a dedicated calories-burned history', async () => {
    render(
      <ThemeProvider>
        <CaloriesBurnedHistoryScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(mockGetActiveCalorieSeries).toHaveBeenCalledWith('uid-1', '2026-04-17', '2026-04-23');
    });
    expect(mockBarChart).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [{ date: '2026-04-23', value: 430 }],
        showValueLabels: true,
      }),
    );
  });

  it('keeps the calorie graph visible when daily meal history fails', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockGetCalorieDayHistory.mockRejectedValueOnce(new Error('history unavailable'));

    try {
      const screen = render(
        <ThemeProvider>
          <CaloriesHistoryScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(screen.getByText('Meal history is unavailable right now.')).toBeTruthy();
      });
      expect(mockBarChart).toHaveBeenCalledWith(
        expect.objectContaining({ data: [{ date: '2026-04-23', value: 2100 }] }),
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
