import React from 'react';
import { BackHandler, Text, TouchableOpacity } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '../../i18n';
import { ThemeProvider } from '../../theme';
import { FALLBACK_PLANS } from '../subscriptionConfig';
import { SubscriptionGate } from '../SubscriptionGate';
import type { SubscriptionContextValue } from '../SubscriptionProvider';

let mockSubscription: SubscriptionContextValue;

jest.mock('expo-blur', () => ({
  BlurView: ({ children }: { children?: React.ReactNode }) => children,
}));

jest.mock('../SubscriptionProvider', () => ({
  useSubscription: () => mockSubscription,
}));

function createSubscription(
  overrides: Partial<SubscriptionContextValue> = {},
): SubscriptionContextValue {
  return {
    status: 'active',
    plans: {
      annual: { ...FALLBACK_PLANS.annual, availableForPurchase: true },
      monthly: { ...FALLBACK_PLANS.monthly, availableForPurchase: true },
    },
    busyAction: null,
    errorKey: null,
    developmentBypassActive: false,
    canUseDevelopmentBypass: false,
    purchase: jest.fn(async () => undefined),
    restore: jest.fn(async () => undefined),
    retry: jest.fn(async () => undefined),
    bypassForDevelopment: jest.fn(),
    ...overrides,
  };
}

function renderGate(enabled = true) {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 24, right: 0, bottom: 24, left: 0 },
      }}
    >
      <ThemeProvider>
        <SubscriptionGate enabled={enabled}>
          <TouchableOpacity accessibilityRole="button" testID="child-action">
            <Text>Child action</Text>
          </TouchableOpacity>
        </SubscriptionGate>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('SubscriptionGate', () => {
  const removeBackHandler = jest.fn();

  beforeEach(async () => {
    await i18n.changeLanguage('en');
    jest.clearAllMocks();
    mockSubscription = createSubscription();
    jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({
      remove: removeBackHandler,
    } as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders children without an overlay for active premium', () => {
    const screen = renderGate();

    expect(screen.getByText('Child action')).toBeTruthy();
    expect(screen.queryByLabelText('GoFit Premium subscription required')).toBeNull();
    expect(screen.getByTestId('subscription-gate-content').props.pointerEvents).toBe('auto');
  });

  it('keeps children mounted behind the overlay for inactive premium', () => {
    mockSubscription = createSubscription({ status: 'inactive' });
    const screen = renderGate();

    expect(screen.UNSAFE_getByProps({ testID: 'child-action' })).toBeTruthy();
    expect(screen.getByLabelText('GoFit Premium subscription required')).toBeTruthy();
  });

  it('blocks child pointer and accessibility interaction while gated', () => {
    mockSubscription = createSubscription({ status: 'inactive' });
    const screen = renderGate();
    const background = screen.UNSAFE_getByProps({ testID: 'subscription-gate-content' });

    expect(background.props.pointerEvents).toBe('none');
    expect(background.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('shows checking state without briefly granting interaction', () => {
    mockSubscription = createSubscription({ status: 'checking' });
    const screen = renderGate();

    expect(screen.getByLabelText('GoFit Premium subscription required')).toBeTruthy();
    expect(
      screen.UNSAFE_getByProps({ testID: 'subscription-gate-content' }).props.pointerEvents,
    ).toBe('none');
  });

  it('does not gate when Provider status is idle before onboarding', () => {
    mockSubscription = createSubscription({ status: 'idle' });
    const screen = renderGate();

    expect(screen.queryByLabelText('GoFit Premium subscription required')).toBeNull();
    expect(screen.getByTestId('subscription-gate-content').props.pointerEvents).toBe('auto');
  });

  it.each(['inactive', 'unavailable'] as const)(
    'bypasses subscription presentation without mutating %s Provider state when disabled',
    (status) => {
      const bypassForDevelopment = jest.fn();
      const subscription = createSubscription({ status, bypassForDevelopment });
      mockSubscription = subscription;

      const screen = renderGate(false);

      expect(screen.queryByLabelText('GoFit Premium subscription required')).toBeNull();
      const content = screen.UNSAFE_getByProps({ testID: 'subscription-gate-content' });
      expect(content.props.pointerEvents).toBe('auto');
      expect(content.props.importantForAccessibility).toBe('auto');
      expect(BackHandler.addEventListener).not.toHaveBeenCalled();
      expect(bypassForDevelopment).not.toHaveBeenCalled();
      expect(mockSubscription).toBe(subscription);
      expect(subscription.status).toBe(status);
      expect(subscription.developmentBypassActive).toBe(false);
    },
  );

  it('consumes Android Back while the paywall is visible', () => {
    mockSubscription = createSubscription({ status: 'inactive' });
    renderGate();

    const handler = (BackHandler.addEventListener as jest.Mock).mock.calls[0][1];
    expect(handler()).toBe(true);
  });

  it('removes the overlay after development bypass', () => {
    const bypassForDevelopment = jest.fn();
    mockSubscription = createSubscription({
      status: 'inactive',
      canUseDevelopmentBypass: true,
      bypassForDevelopment,
    });
    const screen = renderGate();

    fireEvent.press(
      screen.getByRole('button', {
        name: 'Continue without a subscription (development only)',
      }),
    );
    expect(bypassForDevelopment).toHaveBeenCalledTimes(1);

    mockSubscription = createSubscription({
      status: 'active',
      canUseDevelopmentBypass: true,
      developmentBypassActive: true,
    });
    screen.rerender(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 24, right: 0, bottom: 24, left: 0 },
        }}
      >
        <ThemeProvider>
          <SubscriptionGate>
            <TouchableOpacity accessibilityRole="button" testID="child-action">
              <Text>Child action</Text>
            </TouchableOpacity>
          </SubscriptionGate>
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    expect(screen.queryByLabelText('GoFit Premium subscription required')).toBeNull();
    expect(screen.getByTestId('subscription-gate-content').props.pointerEvents).toBe('auto');
  });
});
