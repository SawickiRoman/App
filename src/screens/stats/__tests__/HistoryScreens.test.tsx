import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { useAuthStore } from '../../../store/authStore';
import {
  getActiveCalorieSeries,
  getCalorieSeries,
  getStatsDateRange,
  getWeightSeries,
} from '../../../services/stats';
import { CaloriesHistoryScreen } from '../CaloriesHistoryScreen';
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
});
