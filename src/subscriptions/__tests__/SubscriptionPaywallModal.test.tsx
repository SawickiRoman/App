import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '../../i18n';
import { ThemeProvider } from '../../theme';
import { FALLBACK_PLANS } from '../subscriptionConfig';
import { SubscriptionPaywallModal } from '../SubscriptionPaywallModal';
import { SubscriptionProvider } from '../SubscriptionProvider';
import type {
  SubscriptionActionResult,
  SubscriptionGateway,
  SubscriptionPlanId,
  SubscriptionSnapshot,
} from '../subscriptionGateway';

jest.mock('expo-blur', () => {
  return {
    BlurView: ({ children }: { children?: React.ReactNode }) => children,
  };
});

const activeSnapshot: SubscriptionSnapshot = {
  availability: 'active',
  plans: FALLBACK_PLANS,
};
const inactiveSnapshot: SubscriptionSnapshot = {
  availability: 'inactive',
  plans: {
    annual: { ...FALLBACK_PLANS.annual, availableForPurchase: true },
    monthly: { ...FALLBACK_PLANS.monthly, availableForPurchase: true },
  },
};
const unavailableSnapshot: SubscriptionSnapshot = {
  availability: 'unavailable',
  plans: FALLBACK_PLANS,
};

class Deferred<T> {
  promise: Promise<T>;
  resolve!: (value: T) => void;

  constructor() {
    this.promise = new Promise<T>((resolve) => {
      this.resolve = resolve;
    });
  }
}

class FakeGateway implements SubscriptionGateway {
  identify = jest.fn(async () => undefined);
  reset = jest.fn(async () => undefined);
  getSnapshot = jest.fn(async () => this.snapshot);
  purchase = jest.fn(async (_planId: SubscriptionPlanId) => this.purchaseResult);
  restore = jest.fn(async () => this.restoreResult);
  snapshot = inactiveSnapshot;
  purchaseResult: SubscriptionActionResult = { status: 'active', snapshot: activeSnapshot };
  restoreResult: SubscriptionActionResult = { status: 'active', snapshot: activeSnapshot };
  listeners = new Set<(snapshot: SubscriptionSnapshot) => void>();

  subscribe(listener: (snapshot: SubscriptionSnapshot) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

function renderModal({
  gateway = new FakeGateway(),
  allowDevelopmentBypass = false,
}: {
  gateway?: FakeGateway;
  allowDevelopmentBypass?: boolean;
} = {}) {
  const screen = render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 24, right: 0, bottom: 24, left: 0 },
      }}
    >
      <ThemeProvider>
        <SubscriptionProvider
          gateway={gateway}
          userId="uid-1"
          allowDevelopmentBypass={allowDevelopmentBypass}
        >
          <SubscriptionPaywallModal />
        </SubscriptionProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

  return { ...screen, gateway };
}

describe('SubscriptionPaywallModal', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('selects annual and shows three-day trial plus yearly auto-renewal by default', async () => {
    const screen = renderModal();

    expect(
      await screen.findByRole('header', { name: '3 days free. All of GoFit is yours.' }),
    ).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Annual/ }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByRole('button', { name: 'Try 3 days free' })).toBeTruthy();
    expect(
      screen.getByText('Then ₪150 per year. Automatically renews every year until cancelled.'),
    ).toBeTruthy();
  });

  it('switches to monthly and updates the auto-renewal disclosure', async () => {
    const screen = renderModal();

    fireEvent.press(await screen.findByRole('radio', { name: /Monthly/ }));

    expect(screen.getByRole('radio', { name: /Monthly/ }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(
      screen.getByText('Then ₪15 per month. Automatically renews every month until cancelled.'),
    ).toBeTruthy();
  });

  it('shows the annual saving and monthly equivalent', async () => {
    const screen = renderModal();

    expect(await screen.findByText('₪12.50/month · save ₪30')).toBeTruthy();
  });

  it('disables purchase and shows unavailable copy without an offering', async () => {
    const gateway = new FakeGateway();
    gateway.snapshot = unavailableSnapshot;
    const screen = renderModal({ gateway });

    expect(
      await screen.findByText(
        'Purchases are temporarily unavailable while store setup is completed.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try 3 days free' })).toBeDisabled();
  });

  it('shares the busy guard across purchase and restore controls', async () => {
    const gateway = new FakeGateway();
    const purchase = new Deferred<SubscriptionActionResult>();
    gateway.purchase.mockReturnValue(purchase.promise);
    const screen = renderModal({ gateway });

    fireEvent.press(await screen.findByRole('button', { name: 'Try 3 days free' }));

    expect(screen.getByRole('button', { name: 'Try 3 days free' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Restore purchases' })).toBeDisabled();

    purchase.resolve({ status: 'cancelled' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Try 3 days free' })).not.toBeDisabled(),
    );
  });

  it('shows an inline recoverable error and retry action', async () => {
    const gateway = new FakeGateway();
    gateway.snapshot = unavailableSnapshot;
    const screen = renderModal({ gateway });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The store is unavailable. Try again shortly.',
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('opens terms and privacy inside the same overlay and returns to the paywall', async () => {
    const screen = renderModal();

    fireEvent.press(await screen.findByRole('button', { name: 'Terms' }));
    expect(screen.getByRole('header', { name: 'Terms' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Back to subscription' }));
    expect(
      screen.getByRole('header', { name: '3 days free. All of GoFit is yours.' }),
    ).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Privacy' }));
    expect(screen.getByRole('header', { name: 'Privacy' })).toBeTruthy();
  });

  it('renders the development bypass only when allowed', async () => {
    const hidden = renderModal({ allowDevelopmentBypass: false });
    await hidden.findByRole('button', { name: 'Try 3 days free' });
    expect(
      hidden.queryByRole('button', { name: 'Continue without a subscription (development only)' }),
    ).toBeNull();

    const visible = renderModal({ allowDevelopmentBypass: true });
    expect(
      await visible.findByRole('button', {
        name: 'Continue without a subscription (development only)',
      }),
    ).toBeTruthy();
  });

  it('does not expose close, dismiss, or background actions', async () => {
    const screen = renderModal();

    await screen.findByRole('button', { name: 'Try 3 days free' });

    expect(screen.queryByRole('button', { name: /close|dismiss|cancel/i })).toBeNull();
    expect(screen.queryByTestId('subscription-paywall-backdrop-button')).toBeNull();
  });
});
