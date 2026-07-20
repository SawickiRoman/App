import React from 'react';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { Alert, ScrollView, StyleSheet } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { colors, spacing } from '../../../theme/tokens';
import { MoreScreen } from '../MoreScreen';
import { useAuthStore } from '../../../store/authStore';
import { useProductWalkthroughStore } from '../../../features/productWalkthrough/productWalkthroughStore';
import type { UserSettingsDoc } from '../../../types/firestore';
import { deleteAccount } from '../../../services/accountDeletion';
import { signOutSession } from '../../../services/auth';
import { signOutAllDevices } from '../../../services/sessionSecurity';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: jest.fn(() => true),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useSafeAreaInsets: () => ({ bottom: 0 }),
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

jest.mock('../../../services/accountDeletion', () => ({
  deleteAccount: jest.fn(),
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

const mockDeleteAccount = deleteAccount as jest.MockedFunction<typeof deleteAccount>;
const mockSignOutSession = signOutSession as jest.MockedFunction<typeof signOutSession>;
const mockSignOutAllDevices = signOutAllDevices as jest.MockedFunction<typeof signOutAllDevices>;

function renderScreen(settingsOverrides: Partial<UserSettingsDoc> = {}) {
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
      settings: createSettings(settingsOverrides),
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

function getConfirmationDialog(screen: ReturnType<typeof render>, title = 'Delete account?') {
  const heading = screen.getByRole('header', { name: title });
  const dialogCard = heading.parent?.parent;
  if (!dialogCard) {
    throw new Error('Expected the AppConfirmDialog card.');
  }
  return within(dialogCard);
}

describe('MoreScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDeleteAccount.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    act(() => {
      useAuthStore.getState().reset();
      useProductWalkthroughStore.getState().reset();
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
  ])('opens the inline picker modal when %s is pressed', async (label, first, second) => {
    const { navigation, screen } = renderScreen();

    fireEvent.press(screen.getByText(label));
    await settleAsyncState();

    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(screen.getByText(first)).toBeTruthy();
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

  it('opens health app connections from the More list', async () => {
    const { navigation, screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Connections'));

    expect(navigation.navigate).toHaveBeenCalledWith('Connections');
  });

  it('opens subscription management from the More list', async () => {
    const { navigation, screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Subscription'));

    expect(navigation.navigate).toHaveBeenCalledWith('Subscription');
  });

  it('shows App Guide before Terms and replays the walkthrough when pressed', async () => {
    await act(async () => {
      await useProductWalkthroughStore.getState().loadForUser('user-1');
    });
    const { screen } = renderScreen();
    await settleAsyncState();

    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered.indexOf('App Guide')).toBeGreaterThan(-1);
    expect(rendered.indexOf('App Guide')).toBeLessThan(rendered.indexOf('Terms & Privacy'));

    fireEvent.press(screen.getByText('App Guide'));

    expect(useProductWalkthroughStore.getState()).toMatchObject({
      activeStep: 1,
      isPreparingStep: true,
      userId: 'user-1',
    });
  });

  it('shows account deletion last and asks for destructive confirmation', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered.indexOf('Delete account')).toBeGreaterThan(
      rendered.indexOf('Sign out all devices'),
    );

    fireEvent.press(screen.getByText('Delete account'));

    expect(screen.getByText('Delete account?')).toBeTruthy();
    expect(
      screen.getByText(
        'This permanently deletes your account and completely erases your GoFit data. This cannot be undone. Active App Store or Google Play subscriptions must be canceled separately.',
      ),
    ).toBeTruthy();
    expect(getConfirmationDialog(screen).getByText('Delete account')).toBeTruthy();
  });

  it.each([
    ['Log Out', 'Log Out', colors.dark.textPrimary, colors.dark.primary],
    ['Sign out all devices', 'Sign out all devices', colors.dark.textPrimary, colors.dark.primary],
    ['Delete account', 'Delete account?', colors.dark.error, colors.dark.error],
  ])(
    'uses the correct public color role for %s and its confirmation action',
    async (rowTitle, dialogTitle, expectedRowColor, expectedConfirmationColor) => {
      const { screen } = renderScreen({ theme: 'dark' });
      await settleAsyncState();

      expect(StyleSheet.flatten(screen.getByText(rowTitle).props.style).color).toBe(
        expectedRowColor,
      );

      fireEvent.press(screen.getByText(rowTitle));

      const dialog = getConfirmationDialog(screen, dialogTitle);
      const confirmButton = dialog.getByRole('button', { name: rowTitle });
      const confirmStyle = confirmButton.props.style;
      expect(
        StyleSheet.flatten(
          typeof confirmStyle === 'function' ? confirmStyle({ pressed: false }) : confirmStyle,
        ).backgroundColor,
      ).toBe(expectedConfirmationColor);
    },
  );

  it('does not delete the account when confirmation is canceled', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Delete account'));
    fireEvent.press(getConfirmationDialog(screen).getByRole('button', { name: 'Cancel' }));

    expect(mockDeleteAccount).not.toHaveBeenCalled();
  });

  it('signs out the current session after confirming logout', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Log Out'));
    await act(async () => {
      fireEvent.press(
        getConfirmationDialog(screen, 'Log Out').getByRole('button', { name: 'Log Out' }),
      );
      await Promise.resolve();
    });

    expect(mockSignOutSession).toHaveBeenCalledTimes(1);
    expect(mockSignOutAllDevices).not.toHaveBeenCalled();
  });

  it('signs out every device before ending the current session after confirmation', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Sign out all devices'));
    await act(async () => {
      fireEvent.press(
        getConfirmationDialog(screen, 'Sign out all devices').getByRole('button', {
          name: 'Sign out all devices',
        }),
      );
      await Promise.resolve();
    });

    expect(mockSignOutAllDevices).toHaveBeenCalledTimes(1);
    expect(mockSignOutSession).toHaveBeenCalledTimes(1);
    expect(mockSignOutAllDevices.mock.invocationCallOrder[0]).toBeLessThan(
      mockSignOutSession.mock.invocationCallOrder[0],
    );
  });

  it('deletes once and blocks repeated deletion presses while pending', async () => {
    let finishDeletion: (() => void) | undefined;
    mockDeleteAccount.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishDeletion = resolve;
        }),
    );
    const { screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Delete account'));
    await act(async () => {
      const dialog = getConfirmationDialog(screen);
      fireEvent.press(dialog.getByText('Delete account'));
      fireEvent.press(dialog.getByText('Delete account'));
      await Promise.resolve();
    });

    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Delete account?')).toBeTruthy();

    await act(async () => {
      finishDeletion?.();
      await Promise.resolve();
    });
  });

  it('shows a localized error and allows retry when deletion fails', async () => {
    mockDeleteAccount.mockRejectedValueOnce(new Error('deletion failed'));
    const alertSpy = jest.spyOn(Alert, 'alert');
    const { screen } = renderScreen();
    await settleAsyncState();

    fireEvent.press(screen.getByText('Delete account'));
    await act(async () => {
      fireEvent.press(getConfirmationDialog(screen).getByText('Delete account'));
      await Promise.resolve();
    });

    expect(alertSpy).toHaveBeenLastCalledWith("We couldn't delete your account. Please try again.");

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    fireEvent.press(screen.getByText('Delete account'));
    expect(screen.getByText('Delete account?')).toBeTruthy();
  });

  it('registers the More row walkthrough targets', async () => {
    const { screen } = renderScreen();
    await settleAsyncState();

    expect(screen.getByTestId('walkthrough-target-more-goals')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-target-more-reminders')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-target-more-premade')).toBeTruthy();
    expect(screen.queryByTestId('walkthrough-target-more-appearance')).toBeNull();
  });

  it('prepares a More walkthrough row before allowing its measurement', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    const { screen } = renderScreen();
    await settleAsyncState();

    act(() => {
      useProductWalkthroughStore.getState().goToStep(8);
    });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(true);
    const scrollView = screen.UNSAFE_getByType(ScrollView);
    fireEvent(scrollView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
    fireEvent(scrollView, 'contentSizeChange', 390, 1000);

    fireEvent(screen.getByTestId('walkthrough-settings-section'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 180, width: 350, height: 600 } },
    });
    fireEvent(screen.getByTestId('walkthrough-settings-card'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 30, width: 350, height: 550 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-more-reminders'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 220, width: 350, height: 70 } },
    });

    expect(scrollTo).toHaveBeenCalledWith({
      y: 180 + 30 + 220 - 280,
      animated: true,
    });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(true);
    const preparingGeneration = useProductWalkthroughStore.getState().measurementGeneration;

    fireEvent.scroll(scrollView, {
      nativeEvent: { contentOffset: { x: 0, y: 180 + 30 + 220 - 280 } },
    });

    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);

    fireEvent(scrollView, 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: 0, y: 180 + 30 + 220 - 280 },
        contentSize: { width: 390, height: 1000 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });

    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);
    expect(useProductWalkthroughStore.getState().measurementGeneration).toBe(
      preparingGeneration + 1,
    );

    useProductWalkthroughStore
      .getState()
      .registerTarget('more-reminders', 'settled-row', 1, preparingGeneration + 1, {
        x: 10,
        y: 20,
        width: 350,
        height: 70,
      });
    expect(useProductWalkthroughStore.getState().targets['more-reminders']).toMatchObject({
      ownerId: 'settled-row',
      generation: preparingGeneration + 1,
    });
  });

  it('completes a zero-distance More scroll without waiting for momentum', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    const { screen } = renderScreen();
    await settleAsyncState();
    const scrollView = screen.UNSAFE_getByType(ScrollView);
    fireEvent(scrollView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
    fireEvent(scrollView, 'contentSizeChange', 390, 1000);

    act(() => useProductWalkthroughStore.getState().goToStep(7));
    fireEvent(screen.getByTestId('walkthrough-settings-section'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 600 } },
    });
    fireEvent(screen.getByTestId('walkthrough-settings-card'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 550 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-more-goals'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 70 } },
    });

    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);
  });

  it('completes when an animated More scroll settles at a clamped offset', async () => {
    jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    const { screen } = renderScreen();
    await settleAsyncState();
    const scrollView = screen.UNSAFE_getByType(ScrollView);
    fireEvent(scrollView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
    fireEvent(scrollView, 'contentSizeChange', 390, 1020);

    act(() => useProductWalkthroughStore.getState().goToStep(9));
    fireEvent(screen.getByTestId('walkthrough-settings-section'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 180, width: 350, height: 600 } },
    });
    fireEvent(screen.getByTestId('walkthrough-settings-card'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 30, width: 350, height: 550 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-more-premade'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 500, width: 350, height: 70 } },
    });

    fireEvent.scroll(scrollView, {
      nativeEvent: { contentOffset: { x: 0, y: 300 } },
    });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(true);

    fireEvent(scrollView, 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: 0, y: 420 },
        contentSize: { width: 390, height: 1020 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });

    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);
  });

  it('prepares a later More row immediately when it shares the current maximum offset', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    const { screen } = renderScreen();
    await settleAsyncState();
    const scrollView = screen.UNSAFE_getByType(ScrollView);

    fireEvent(scrollView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
    fireEvent(scrollView, 'contentSizeChange', 390, 1020);
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 420 },
        contentSize: { width: 390, height: 1020 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });

    act(() => useProductWalkthroughStore.getState().goToStep(9));
    fireEvent(screen.getByTestId('walkthrough-settings-section'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 180, width: 350, height: 600 } },
    });
    fireEvent(screen.getByTestId('walkthrough-settings-card'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 30, width: 350, height: 550 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-more-premade'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 500, width: 350, height: 70 } },
    });

    expect(scrollTo).toHaveBeenCalledWith({ y: 420, animated: true });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);
  });

  it('ignores a late momentum event from a previous More step', async () => {
    jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    const { screen } = renderScreen();
    await settleAsyncState();
    const scrollView = screen.UNSAFE_getByType(ScrollView);
    fireEvent(scrollView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
    fireEvent(scrollView, 'contentSizeChange', 390, 1200);

    act(() => useProductWalkthroughStore.getState().goToStep(8));
    fireEvent(screen.getByTestId('walkthrough-settings-section'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 180, width: 350, height: 600 } },
    });
    fireEvent(screen.getByTestId('walkthrough-settings-card'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 30, width: 350, height: 550 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-more-reminders'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 220, width: 350, height: 70 } },
    });
    fireEvent.scroll(scrollView, {
      nativeEvent: { contentOffset: { x: 0, y: 150 } },
    });

    act(() => useProductWalkthroughStore.getState().goToStep(9));
    fireEvent(screen.getByTestId('walkthrough-target-more-premade'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 500, width: 350, height: 70 } },
    });

    fireEvent(scrollView, 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: 0, y: 150 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });

    expect(useProductWalkthroughStore.getState()).toMatchObject({
      activeStep: 9,
      isPreparingStep: true,
    });
  });
});
