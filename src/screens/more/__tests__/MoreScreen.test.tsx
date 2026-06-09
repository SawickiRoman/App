import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { MoreScreen } from '../MoreScreen';
import { useAuthStore } from '../../../store/authStore';
import type { UserSettingsDoc } from '../../../types/firestore';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: jest.fn(() => true),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('react-native/Libraries/Modal/Modal', () => {
  const React = require('react');

  return {
    __esModule: true,
    default: ({ children, visible }: { children: React.ReactNode; visible: boolean }) =>
      visible ? <>{children}</> : null,
  };
});

jest.mock('../../../services/settings', () => ({
  updateUserSettings: jest.fn(),
}));

jest.mock('../../../services/auth', () => ({
  signOutSession: jest.fn(),
}));

jest.mock('../../../services/sessionSecurity', () => ({
  signOutAllDevices: jest.fn(),
}));

jest.mock('../../../services/weightReminders', () => ({
  cancelWeightReminderAsync: jest.fn(),
  isWeightReminderEnabledAsync: jest.fn(async () => false),
  scheduleWeeklyWeightReminderAsync: jest.fn(async () => true),
}));

jest.mock('../../../services/localReminderSettings', () => ({
  buildDefaultLocalReminderSettings: jest.fn(() => ({
    water: {
      enabled: false,
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    weight: {
      enabled: false,
      weekday: 2,
      hour: 9,
      minute: 0,
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
  })),
  getLocalReminderSettings: jest.fn(async () => ({
    water: {
      enabled: false,
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    weight: {
      enabled: false,
      weekday: 2,
      hour: 9,
      minute: 0,
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
  })),
}));

function createSettings(overrides: Partial<UserSettingsDoc> = {}): UserSettingsDoc {
  return {
    theme: 'system',
    language: 'en',
    weekStart: 'sunday',
    updatedAt: '2026-04-19T12:00:00.000Z',
    ...overrides,
  };
}

function renderScreen() {
  act(() => {
    useAuthStore.setState({
      user: { uid: 'user-1' } as never,
      profile: {
        uid: 'user-1',
        email: 'alex@example.com',
        nickname: 'alex',
        createdAt: '2026-04-19T12:00:00.000Z',
        onboardingComplete: true,
      },
      currentProfile: {
        sex: 'male',
        age: 30,
        weightKg: 82,
        startingWeightKg: 82,
        desiredWeightKg: 82,
        heightCm: 180,
        goalDirection: 'maintain',
        paceKgPerWeek: 0,
        activityLevel: 'moderate',
        lastWeighInAt: '2026-04-19T12:00:00.000Z',
        goals: {
          calories: 2100,
          proteinGrams: 160,
          fatGrams: 70,
          carbsGrams: 200,
          waterMl: 2900,
        },
        computedGoals: {
          calories: 2100,
          proteinGrams: 160,
          fatGrams: 70,
          carbsGrams: 200,
          waterMl: 2900,
        },
        goalOverrides: {
          calories: null,
          proteinGrams: null,
          fatGrams: null,
          carbsGrams: null,
        },
        updatedAt: '2026-04-19T12:00:00.000Z',
      },
      settings: createSettings(),
      isHydrating: false,
    });
  });

  const navigation = {
    navigate: jest.fn(),
  };

  const screen = render(
    <ThemeProvider>
      <MoreScreen navigation={navigation as never} route={{ key: 'MoreHome', name: 'MoreHome' }} />
    </ThemeProvider>,
  );

  return { navigation, screen };
}

async function settleAsyncState() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('MoreScreen', () => {
  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
    });
  });

  it('shows direct settings rows in More without navigating through a separate Settings menu', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('Appearance')).toBeTruthy();
    expect(screen.getByText('Week starting date')).toBeTruthy();
    expect(screen.getByText('Language')).toBeTruthy();
    expect(screen.getAllByText('Reminders')).toHaveLength(1);
  });

  it.each([
    ['Appearance', 'System Default', 'Light'],
    ['Week starting date', 'Sunday', 'Monday'],
    ['Language', 'English', 'Hebrew'],
  ])('opens the inline picker modal when %s is pressed', (label, first, second) => {
    const { navigation, screen } = renderScreen();

    fireEvent.press(screen.getByText(label));

    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(screen.getAllByText(first).length).toBeGreaterThan(1);
    expect(screen.getByText(second)).toBeTruthy();
    expect(screen.getByText('Cancel')).toBeTruthy();
  });

  it('keeps the weekly weigh-in reminder inside the Reminders screen', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    expect(screen.queryByText('Weekly weigh-in reminder')).toBeNull();
  });

  it('opens the Feedback screen from the More list', async () => {
    const { navigation, screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Feedback'));

    expect(navigation.navigate).toHaveBeenCalledWith('Feedback');
  });

  it('registers the goals, reminders, and appearance walkthrough targets', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    expect(screen.getByTestId('walkthrough-target-more-goals')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-target-more-reminders')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-target-more-appearance')).toBeTruthy();
  });
});
