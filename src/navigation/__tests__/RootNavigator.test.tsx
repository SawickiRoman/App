import React from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react-native';
import { useAuthStore } from '../../store/authStore';

const mockUser = {
  uid: 'user-1',
  email: 'alex@example.com',
  emailVerified: true,
  providerData: [{ providerId: 'password' }],
};
const mockProfile = {
  uid: 'user-1',
  email: 'alex@example.com',
  nickname: 'alex',
  createdAt: '2026-04-16T08:00:00.000Z',
  onboardingComplete: true,
};
const mockCurrentProfile = {
  sex: 'male',
  age: 30,
  weightKg: 82,
  heightCm: 180,
  goalDirection: 'maintain',
  paceKgPerWeek: 0,
  activityLevel: 'moderate',
  goals: {
    calories: 2100,
    proteinGrams: 160,
    fatGrams: 70,
    carbsGrams: 200,
    waterMl: 2800,
  },
  updatedAt: '2026-04-16T08:00:00.000Z',
};
const mockSettings = {
  theme: 'system',
  language: 'en',
  weekStart: 'sunday',
  updatedAt: '2026-04-16T08:00:00.000Z',
};
const mockEntitlement = {
  status: 'premium',
  source: 'google_play',
  productId: 'premium_yearly',
  purchaseTokenHash: 'token-hash',
  expiresAtMillis: 4102444800000,
  expiresAt: '2099-01-01T00:00:00.000Z',
};
const mockOnAuthChange = jest.fn((callback: (user: typeof mockUser | null) => void) => {
  void callback(mockUser);
  return jest.fn();
});
const mockGetUserProfileWithCache = jest.fn(async () => mockProfile);
const mockResolveSessionUserForAccess = jest.fn(async () => mockUser);
const mockGetCurrentProfileWithCache = jest.fn(async () => mockCurrentProfile);
const mockGetSettingsWithCache = jest.fn(async () => mockSettings);
const mockSyncUserEntitlement = jest.fn(async () => mockEntitlement);

jest.mock('@react-navigation/native', () => ({
  NavigationContainer: ({ children }: { children: React.ReactNode }) => {
    const ReactNative = require('react-native') as typeof import('react-native');
    return <ReactNative.View>{children}</ReactNative.View>;
  },
  createNavigationContainerRef: () => ({
    isReady: jest.fn(() => false),
    navigate: jest.fn(),
  }),
}));

jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: ({ children }: { children: React.ReactNode }) => {
      const ReactNative = require('react-native') as typeof import('react-native');
      return <ReactNative.View>{children}</ReactNative.View>;
    },
    Screen: ({
      component: Component,
      children,
    }: {
      component?: React.ComponentType;
      children?: () => React.ReactNode;
    }) => {
      if (Component) {
        return <Component />;
      }

      return <>{children?.()}</>;
    },
  }),
}));

jest.mock('../AuthStack', () => ({
  AuthStack: () => {
    const ReactNative = require('react-native') as typeof import('react-native');
    return <ReactNative.Text>Auth Stack</ReactNative.Text>;
  },
}));

jest.mock('../AppTabs', () => ({
  AppTabs: () => {
    const ReactNative = require('react-native') as typeof import('react-native');
    return <ReactNative.Text>App Tabs</ReactNative.Text>;
  },
}));

jest.mock('../OnboardingStack', () => ({
  OnboardingStack: () => {
    const ReactNative = require('react-native') as typeof import('react-native');
    return <ReactNative.Text>Onboarding Stack</ReactNative.Text>;
  },
}));

jest.mock('../../screens/weight/WeightPromptModalScreen', () => ({
  WeightPromptModalScreen: () => {
    const ReactNative = require('react-native') as typeof import('react-native');
    return <ReactNative.Text>Weight Prompt</ReactNative.Text>;
  },
}));

jest.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('../../theme', () => ({
  useTheme: () => ({
    colors: {
      background: '#fff',
      primary: '#000',
      textSecondary: '#666',
      textPrimary: '#111',
    },
  }),
}));

jest.mock('../../services/auth', () => ({
  getUserProfileWithCache: mockGetUserProfileWithCache,
  onAuthChange: mockOnAuthChange,
  requiresEmailVerification: jest.fn(() => false),
  resolveSessionUserForAccess: mockResolveSessionUserForAccess,
}));

jest.mock('../../services/profile', () => ({
  getCurrentProfileWithCache: mockGetCurrentProfileWithCache,
}));

jest.mock('../../services/settings', () => ({
  getSettingsWithCache: mockGetSettingsWithCache,
}));

jest.mock('../../services/sessionSecurity', () => ({
  recordSessionHeartbeat: jest.fn(async () => undefined),
}));

jest.mock('../../services/offlineCache', () => ({
  sweepExpiredDayCaches: jest.fn(async () => undefined),
}));

jest.mock('../../services/weightReminders', () => ({
  isWeightReminderNotificationRequest: jest.fn(() => false),
}));

jest.mock('../../services/subscriptions', () => ({
  syncUserEntitlement: mockSyncUserEntitlement,
}));

describe('RootNavigator subscription hydration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    act(() => {
      useAuthStore.getState().reset();
      useAuthStore.setState({
        user: null,
        profile: null,
        currentProfile: null,
        settings: null,
        entitlement: null,
        isHydrating: true,
      });
    });
  });

  afterEach(() => {
    cleanup();
    act(() => {
      useAuthStore.getState().reset();
    });
  });

  it('hydrates synced entitlement into the auth store during root auth hydration', async () => {
    const { RootNavigator } = require('../RootNavigator') as typeof import('../RootNavigator');

    render(<RootNavigator />);

    await waitFor(() => {
      expect(useAuthStore.getState().entitlement).toEqual(mockEntitlement);
    });

    expect(mockOnAuthChange).toHaveBeenCalledTimes(1);
    expect(mockSyncUserEntitlement).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().user).toEqual(mockUser);
  });
});
