import React from 'react';
import { Text, View } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import type { User } from 'firebase/auth';

import { ThemeProvider } from '../../theme';
import { RootNavigator } from '../RootNavigator';
import { useAuthStore } from '../../store/authStore';
import type { UserProfile } from '../../services/auth';

const MockText = Text;
const MockView = View;
let mockAuthChangeUser: User | null = null;
let mockAccountProfile: UserProfile | null = null;
let mockSubscriptionGateEnabled: boolean | undefined;

jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
}));

jest.mock('../AuthStack', () => ({
  AuthStack: () => <MockText>Auth Stack</MockText>,
}));

jest.mock('../OnboardingStack', () => ({
  OnboardingStack: () => <MockText>Onboarding Stack</MockText>,
}));

jest.mock('../AppTabs', () => ({
  AppTabs: () => <MockText>App Tabs</MockText>,
}));

jest.mock('../../subscriptions', () => ({
  SubscriptionGate: ({ children, enabled }: { children: React.ReactNode; enabled?: boolean }) => {
    mockSubscriptionGateEnabled = enabled;
    return (
      <MockView testID="subscription-gate">
        <MockText>Subscription Gate</MockText>
        {children}
      </MockView>
    );
  },
}));

jest.mock('../../services/auth', () => ({
  getUserProfileWithCache: jest.fn(async () => mockAccountProfile),
  onAuthChange: jest.fn((callback: (user: User | null) => void) => {
    callback(mockAuthChangeUser);
    return () => undefined;
  }),
  requiresEmailVerification: jest.fn(() => false),
  resolveSessionUserForAccess: jest.fn(async (user: User) => user),
}));

jest.mock('../../services/profile', () => ({
  getCurrentProfileWithCache: jest.fn(async () => null),
}));

jest.mock('../../services/settings', () => ({
  getSettingsWithCache: jest.fn(async () => null),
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

function createUser(): User {
  return {
    uid: 'uid-1',
    email: 'alex@example.com',
    emailVerified: true,
    providerData: [],
  } as unknown as User;
}

function createProfile(onboardingComplete: boolean): UserProfile {
  return {
    uid: 'uid-1',
    email: 'alex@example.com',
    nickname: 'alex',
    createdAt: '2026-07-14T00:00:00.000Z',
    onboardingComplete,
  };
}

function renderNavigator(subscriptionGateEnabled = true) {
  return render(
    <ThemeProvider>
      <RootNavigator subscriptionGateEnabled={subscriptionGateEnabled} />
    </ThemeProvider>,
  );
}

describe('RootNavigator subscription placement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthChangeUser = null;
    mockAccountProfile = null;
    mockSubscriptionGateEnabled = undefined;
    useAuthStore.setState({
      user: null,
      profile: null,
      currentProfile: null,
      settings: null,
      isHydrating: false,
    });
  });

  it('does not mount the subscription gate for signed-out users', async () => {
    const screen = renderNavigator();

    expect(await screen.findByText('Auth Stack')).toBeTruthy();
    expect(screen.queryByTestId('subscription-gate')).toBeNull();
  });

  it('does not mount the subscription gate during onboarding', async () => {
    const user = createUser();
    const profile = createProfile(false);
    mockAuthChangeUser = user;
    mockAccountProfile = profile;
    useAuthStore.setState({
      user,
      profile,
      isHydrating: false,
    });
    const screen = renderNavigator();

    expect(await screen.findByText('Onboarding Stack')).toBeTruthy();
    expect(screen.queryByTestId('subscription-gate')).toBeNull();
  });

  it('mounts AppTabs through the subscription gate for completed profiles', async () => {
    const user = createUser();
    const profile = createProfile(true);
    mockAuthChangeUser = user;
    mockAccountProfile = profile;
    useAuthStore.setState({
      user,
      profile,
      isHydrating: false,
    });
    const screen = renderNavigator();

    await waitFor(() => expect(screen.getByTestId('subscription-gate')).toBeTruthy());
    expect(screen.getByText('App Tabs')).toBeTruthy();
  });

  it('disables the subscription gate for completed profiles when configured off', async () => {
    const user = createUser();
    const profile = createProfile(true);
    mockAuthChangeUser = user;
    mockAccountProfile = profile;
    useAuthStore.setState({
      user,
      profile,
      isHydrating: false,
    });
    const screen = renderNavigator(false);

    await waitFor(() => expect(screen.getByTestId('subscription-gate')).toBeTruthy());
    expect(mockSubscriptionGateEnabled).toBe(false);
  });
});
