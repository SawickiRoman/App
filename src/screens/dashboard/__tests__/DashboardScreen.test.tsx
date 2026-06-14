import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { DashboardScreen } from '../DashboardScreen';

const mockNavigate = jest.fn();
const mockParentNavigate = jest.fn();
const mockSubscribeToHealthSample = jest.fn();

jest.mock('@react-navigation/native', () => ({
  createNavigationContainerRef: () => ({
    isReady: jest.fn(() => false),
    navigate: jest.fn(),
  }),
  useNavigation: () => ({ navigate: mockNavigate }),
  useIsFocused: () => true,
}));

jest.mock(
  '../../../services/healthSamples',
  () => ({
    subscribeToHealthSample: (...args: unknown[]) => mockSubscribeToHealthSample(...args),
  }),
  { virtual: true },
);

jest.mock('../../../components/CaloriesDonut', () => ({
  CaloriesDonut: ({ eaten, target }: { eaten: number; target: number }) => {
    const React = require('react');
    const { Text } = require('react-native');

    return <Text>{`calories:${eaten}/${target}`}</Text>;
  },
}));

jest.mock('../../../components/MacrosHalfPie', () => ({
  MacrosHalfPie: () => {
    const React = require('react');
    const { Text } = require('react-native');

    return <Text>macros</Text>;
  },
}));

jest.mock('../../../components/WaterBar', () => ({
  WaterBar: () => {
    const React = require('react');
    const { Text } = require('react-native');

    return <Text>water</Text>;
  },
}));

jest.mock('../../../components/WaterQuickAddSheet', () => ({
  WaterQuickAddSheet: () => null,
}));

jest.mock('../../../components/WeekStrip', () => ({
  WeekStrip: () => {
    const React = require('react');
    const { Text } = require('react-native');

    return <Text>week</Text>;
  },
}));

jest.mock('../../../services/dashboard', () => ({
  ensureTodayDayDoc: jest.fn(async () => undefined),
  getEmptyDayDoc: (date: string) => ({
    date,
    totals: { calories: 0, proteinGrams: 0, fatGrams: 0, carbsGrams: 0 },
    meals: [],
    water_ml: 0,
  }),
  subscribeToDayDoc: jest.fn((_uid, date, onChange) => {
    onChange({
      status: 'ready',
      data: {
        date,
        totals: { calories: 600, proteinGrams: 40, fatGrams: 20, carbsGrams: 70 },
        meals: [{ id: 'meal-1' }],
        water_ml: 500,
      },
    });
    return jest.fn();
  }),
  subscribeToWeekDaySummaries: jest.fn((_uid, _start, _end, onChange) => {
    onChange([]);
    return jest.fn();
  }),
}));

jest.mock('../../../services/dayWater', () => ({
  addWaterToDay: jest.fn(),
}));

jest.mock('../../../store/authStore', () => ({
  useAuthStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      user: { uid: 'uid-1' },
      currentProfile: {
        goals: {
          calories: 2100,
          proteinGrams: 140,
          fatGrams: 70,
          carbsGrams: 230,
          waterMl: 2500,
        },
        lastWeighInAt: '2026-05-01',
      },
      settings: { weekStart: 'monday' },
    }),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

describe('DashboardScreen health calorie adjustment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSubscribeToHealthSample.mockImplementation((_uid, _dateKey, onChange) => {
      onChange({
        date: '2026-05-07',
        steps: 5000,
        activeKcal: 375,
        sleepMinutes: 420,
        weightKg: null,
        source: 'health_connect',
        syncedAt: '2026-05-07T10:00:00.000Z',
      });
      return jest.fn();
    });
  });

  it('adds synced active calories to the daily calorie target', async () => {
    const navigation = {
      navigate: mockNavigate,
      getParent: () => ({ navigate: mockParentNavigate }),
    };

    const { getByText } = render(
      <ThemeProvider>
        <DashboardScreen navigation={navigation as never} route={{} as never} />
      </ThemeProvider>,
    );

    await waitFor(() => expect(getByText('calories:600/2475')).toBeTruthy());
    expect(mockSubscribeToHealthSample).toHaveBeenCalledWith(
      'uid-1',
      expect.any(String),
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('uses a compact walkthrough target for the week overview', async () => {
    const navigation = {
      navigate: mockNavigate,
      getParent: () => ({ navigate: mockParentNavigate }),
    };

    const screen = render(
      <ThemeProvider>
        <DashboardScreen navigation={navigation as never} route={{} as never} />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('walkthrough-target-dashboard-overview')).toBeTruthy();
      expect(
        StyleSheet.flatten(screen.getByTestId('walkthrough-target-dashboard-overview').props.style),
      ).toBeUndefined();
    });
  });
});
