import React from 'react';
import { render } from '@testing-library/react-native';
import { View } from 'react-native';
import AsyncStorageMock from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import App from '../App';
import { sweepExpiredDayCaches } from '../src/services/offlineCache';

const MockView = View;
const mockAsyncStorage = AsyncStorageMock;
const mockSweepExpiredDayCaches = sweepExpiredDayCaches as jest.Mock;

// Mock safe-area context
jest.mock('react-native-safe-area-context', () => {
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => (
      <MockView>{children}</MockView>
    ),
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <MockView>{children}</MockView>,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: {
      Consumer: ({ children }: { children: (v: object) => React.ReactNode }) =>
        children({ top: 0, bottom: 0, left: 0, right: 0 }),
    },
  };
});

// Mock expo-localization
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
}));

// Mock expo-secure-store
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

jest.mock('expo-notifications', () => ({
  AndroidImportance: {
    DEFAULT: 'default',
  },
  IosAuthorizationStatus: {
    PROVISIONAL: 'provisional',
  },
  SchedulableTriggerInputTypes: {
    DATE: 'date',
    WEEKLY: 'weekly',
  },
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  cancelScheduledNotificationAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
  getLastNotificationResponse: jest.fn(() => null),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
}));

jest.mock('../src/services/auth', () => ({
  getUserProfile: jest.fn().mockResolvedValue(null),
  onAuthChange: jest.fn(() => () => undefined),
  refreshCurrentUser: jest.fn(),
  rememberVerifiedPasswordUserOnDevice: jest.fn(),
  requiresEmailVerification: jest.fn(() => false),
  resolveSessionUserForAccess: jest.fn(async (user) => user),
  sendPasswordReset: jest.fn(),
  sendVerification: jest.fn(),
  signInEmail: jest.fn(),
  signInGoogle: jest.fn(),
  signOutSession: jest.fn(),
  signUpEmail: jest.fn(),
  createUserProfile: jest.fn(),
}));

jest.mock('../src/services/profile', () => ({
  getCurrentProfileWithCache: jest.fn().mockResolvedValue(null),
  refreshCurrentProfileCache: jest.fn().mockResolvedValue(null),
  saveOnboardingProfile: jest.fn(),
  updateWeatherAdjustment: jest.fn(),
}));

jest.mock('../src/services/settings', () => ({
  getSettingsWithCache: jest.fn().mockResolvedValue(null),
}));

jest.mock('../src/services/offlineCache', () => ({
  sweepExpiredDayCaches: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/services/weights', () => ({
  addWeightEntry: jest.fn(),
}));

jest.mock('../src/services/location', () => ({
  requestCurrentLocation: jest.fn().mockResolvedValue({
    granted: false,
    coords: null,
  }),
}));

jest.mock('../src/services/weather', () => ({
  getWeather: jest.fn(),
}));

jest.mock('../src/services/dashboard', () => ({
  ensureTodayDayDoc: jest.fn(),
}));

jest.mock('../src/services/dayMeals', () => ({
  addMealToDay: jest.fn(),
}));

jest.mock('../src/services/premadeDishes', () => ({
  calculatePremadeDishTotals: jest.fn(() => ({
    grams: 0,
    calories: 0,
    proteinGrams: 0,
    fatGrams: 0,
    carbsGrams: 0,
  })),
  deletePremadeDish: jest.fn(),
  getPremadeDishesWithCache: jest.fn().mockResolvedValue([]),
  invalidatePremadeDishesCache: jest.fn(),
  refreshPremadeDishesCache: jest.fn().mockResolvedValue([]),
  savePremadeDish: jest.fn(),
}));

describe('App', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    const { toJSON } = render(<App />);
    expect(toJSON()).toBeTruthy();
  });

  it('sweeps expired offline day caches on app startup', () => {
    render(<App />);

    expect(mockSweepExpiredDayCaches).toHaveBeenCalledTimes(1);
  });
});
