import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { SubscriptionScreen } from '../SubscriptionScreen';
import { useAuthStore } from '../../../store/authStore';
import {
  fetchSubscriptionProducts,
  listenForSubscriptionPurchases,
  restoreSubscriptions,
  startSubscriptionPurchase,
} from '../../../services/subscriptions';
import type { SubscriptionEntitlement } from '../../../types/firestore';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('../../../services/subscriptions', () => ({
  SUBSCRIPTION_PRODUCT_IDS: ['premium_monthly', 'premium_yearly'],
  fetchSubscriptionProducts: jest.fn(),
  listenForSubscriptionPurchases: jest.fn(),
  restoreSubscriptions: jest.fn(),
  startSubscriptionPurchase: jest.fn(),
}));

const mockFetchSubscriptionProducts = fetchSubscriptionProducts as jest.Mock;
const mockListenForSubscriptionPurchases = listenForSubscriptionPurchases as jest.Mock;
const mockRestoreSubscriptions = restoreSubscriptions as jest.Mock;
const mockStartSubscriptionPurchase = startSubscriptionPurchase as jest.Mock;
const mockRemoveListener = jest.fn();

const freeEntitlement: SubscriptionEntitlement = {
  status: 'free',
  source: 'none',
  productId: null,
  purchaseTokenHash: null,
  expiresAtMillis: null,
  expiresAt: null,
};

const premiumEntitlement: SubscriptionEntitlement = {
  status: 'premium',
  source: 'google_play',
  productId: 'premium_yearly',
  purchaseTokenHash: 'hash',
  expiresAtMillis: Date.UTC(2026, 11, 31),
  expiresAt: '2026-12-31T00:00:00.000Z',
};

const testerEntitlement: SubscriptionEntitlement = {
  status: 'tester',
  source: 'manual_tester',
  productId: null,
  purchaseTokenHash: null,
  expiresAtMillis: null,
  expiresAt: null,
};

const monthlyProduct = {
  id: 'premium_monthly',
  title: 'GoFit Premium Monthly',
  displayPrice: '$4.99',
  description: 'Monthly premium',
  subscriptionOffers: [{ offerTokenAndroid: 'monthly-token', displayPrice: '$4.99' }],
};

const yearlyProduct = {
  id: 'premium_yearly',
  title: 'GoFit Premium Yearly',
  displayPrice: '$39.99',
  description: 'Yearly premium',
  subscriptionOffers: [{ offerTokenAndroid: 'yearly-token', displayPrice: '$39.99' }],
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, reject, resolve };
}

function renderScreen(entitlement: SubscriptionEntitlement | null = freeEntitlement) {
  act(() => {
    useAuthStore.setState({
      user: { uid: 'user-1' } as never,
      entitlement,
      isHydrating: false,
    });
  });

  return render(
    <ThemeProvider>
      <SubscriptionScreen />
    </ThemeProvider>,
  );
}

async function renderLoadedScreen(entitlement: SubscriptionEntitlement | null = freeEntitlement) {
  mockFetchSubscriptionProducts.mockResolvedValue({
    available: true,
    products: [monthlyProduct, yearlyProduct],
  });
  const screen = renderScreen(entitlement);
  await waitFor(() => expect(screen.getByText('$4.99')).toBeTruthy());
  return screen;
}

describe('SubscriptionScreen', () => {
  beforeEach(() => {
    mockFetchSubscriptionProducts.mockResolvedValue({
      available: true,
      products: [monthlyProduct, yearlyProduct],
    });
    mockListenForSubscriptionPurchases.mockReturnValue({
      available: true,
      remove: mockRemoveListener,
    });
    mockRestoreSubscriptions.mockResolvedValue({
      available: true,
      entitlement: premiumEntitlement,
      restoredCount: 1,
    });
    mockStartSubscriptionPurchase.mockResolvedValue({ available: true });
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
    });
    jest.clearAllMocks();
  });

  it('shows free status and Google Play offers after loading', async () => {
    const screen = await renderLoadedScreen();

    expect(screen.getByText('Current status')).toBeTruthy();
    expect(screen.getByText('Free')).toBeTruthy();
    expect(screen.getByText('Monthly')).toBeTruthy();
    expect(screen.getByText('$4.99')).toBeTruthy();
    expect(screen.getByText('Yearly')).toBeTruthy();
    expect(screen.getByText('$39.99')).toBeTruthy();
    expect(screen.getByText('Restore purchases')).toBeTruthy();
  });

  it('shows premium Google Play status with expiry when present', async () => {
    const screen = await renderLoadedScreen(premiumEntitlement);

    expect(screen.getByText('Premium')).toBeTruthy();
    expect(screen.getByText('Google Play')).toBeTruthy();
    expect(screen.getByText(/Dec 31, 2026/)).toBeTruthy();
  });

  it('shows tester access badge for manual tester entitlements', async () => {
    const screen = await renderLoadedScreen(testerEntitlement);

    expect(screen.getAllByText('Tester').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Manual tester access')).toBeTruthy();
  });

  it('shows loading while offers are being fetched', () => {
    mockFetchSubscriptionProducts.mockReturnValue(new Promise(() => undefined));

    const screen = renderScreen();

    expect(screen.getByText('Loading subscription options…')).toBeTruthy();
  });

  it('shows billing unavailable when Google Play billing is not available', async () => {
    mockFetchSubscriptionProducts.mockResolvedValue({
      available: false,
      reason: 'unsupported_platform',
      message: 'Google Play subscriptions are only available on Android.',
    });

    const screen = renderScreen();

    await waitFor(() =>
      expect(screen.getByText('Google Play billing is unavailable on this device.')).toBeTruthy(),
    );
  });

  it('shows an offer loading error and allows retry', async () => {
    mockFetchSubscriptionProducts.mockRejectedValueOnce(new Error('network'));
    const screen = renderScreen();

    await waitFor(() =>
      expect(screen.getByText('Could not load subscription options.')).toBeTruthy(),
    );

    mockFetchSubscriptionProducts.mockResolvedValueOnce({
      available: true,
      products: [monthlyProduct, yearlyProduct],
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Retry'));
    });

    await waitFor(() => expect(screen.getByText('$4.99')).toBeTruthy());
  });

  it('starts a purchase and updates entitlement after listener verification', async () => {
    const screen = await renderLoadedScreen();

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Buy Monthly plan'));
    });

    expect(mockStartSubscriptionPurchase).toHaveBeenCalledWith({
      uid: 'user-1',
      productId: 'premium_monthly',
      product: monthlyProduct,
    });
    expect(screen.getByText('Waiting for Google Play confirmation.')).toBeTruthy();

    await act(async () => {
      mockListenForSubscriptionPurchases.mock.calls[0][0].onVerified(premiumEntitlement);
    });

    expect(useAuthStore.getState().entitlement).toEqual(premiumEntitlement);
    expect(screen.getByText('Subscription verified.')).toBeTruthy();
  });

  it('shows pending and verification failure states from purchase listeners', async () => {
    const screen = await renderLoadedScreen();

    await act(async () => {
      mockListenForSubscriptionPurchases.mock.calls[0][0].onPending({
        productId: 'premium_monthly',
      });
    });
    expect(screen.getByText('Purchase is pending in Google Play.')).toBeTruthy();

    await act(async () => {
      mockListenForSubscriptionPurchases.mock.calls[0][0].onError(new Error('verify failed'));
    });
    expect(screen.getByText('Purchase could not be verified.')).toBeTruthy();
  });

  it('shows a generic purchase error when purchase start fails', async () => {
    mockStartSubscriptionPurchase.mockRejectedValueOnce(new Error('request failed'));
    const screen = await renderLoadedScreen();

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Buy Yearly plan'));
    });

    expect(screen.getByText('Purchase failed. Please try again.')).toBeTruthy();
  });

  it('uses one explicit purchase button per offer row', async () => {
    const screen = await renderLoadedScreen();

    expect(screen.queryByLabelText('Buy Monthly subscription')).toBeNull();
    expect(screen.queryByLabelText('Buy Yearly subscription')).toBeNull();
    expect(screen.getByLabelText('Buy Monthly plan')).toBeTruthy();
    expect(screen.getByLabelText('Buy Yearly plan')).toBeTruthy();
  });

  it('disables unavailable offers instead of purchasing without product details', async () => {
    mockFetchSubscriptionProducts.mockResolvedValue({
      available: true,
      products: [monthlyProduct],
    });
    const screen = renderScreen();

    await waitFor(() => expect(screen.getByText('$4.99')).toBeTruthy());

    expect(screen.queryByText('--')).toBeNull();
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThanOrEqual(1);

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Yearly subscription unavailable'));
    });

    expect(mockStartSubscriptionPurchase).not.toHaveBeenCalled();
  });

  it('blocks purchase and restore actions while another billing action is busy', async () => {
    const purchase = createDeferred<{ available: true }>();
    mockStartSubscriptionPurchase.mockReturnValueOnce(purchase.promise);
    const screen = await renderLoadedScreen();

    fireEvent.press(screen.getByLabelText('Buy Monthly plan'));
    fireEvent.press(screen.getByLabelText('Buy Yearly plan'));
    fireEvent.press(screen.getByText('Restore purchases'));

    expect(mockStartSubscriptionPurchase).toHaveBeenCalledTimes(1);
    expect(mockStartSubscriptionPurchase).toHaveBeenCalledWith({
      uid: 'user-1',
      productId: 'premium_monthly',
      product: monthlyProduct,
    });
    expect(mockRestoreSubscriptions).not.toHaveBeenCalled();

    await act(async () => {
      purchase.resolve({ available: true });
      await purchase.promise;
    });
  });

  it('ignores listener callbacks after the screen unmounts', async () => {
    const screen = await renderLoadedScreen();
    screen.unmount();

    await act(async () => {
      mockListenForSubscriptionPurchases.mock.calls[0][0].onVerified(premiumEntitlement);
    });

    expect(useAuthStore.getState().entitlement).toEqual(freeEntitlement);
  });

  it('ignores restore results after the screen unmounts', async () => {
    const restore = createDeferred<{
      available: true;
      entitlement: SubscriptionEntitlement;
      restoredCount: number;
    }>();
    mockRestoreSubscriptions.mockReturnValueOnce(restore.promise);
    const screen = await renderLoadedScreen();

    fireEvent.press(screen.getByText('Restore purchases'));
    screen.unmount();

    await act(async () => {
      restore.resolve({
        available: true,
        entitlement: premiumEntitlement,
        restoredCount: 1,
      });
      await restore.promise;
    });

    expect(useAuthStore.getState().entitlement).toEqual(freeEntitlement);
  });

  it('restores purchases and updates entitlement when a subscription is found', async () => {
    const screen = await renderLoadedScreen();

    await act(async () => {
      fireEvent.press(screen.getByText('Restore purchases'));
    });

    expect(mockRestoreSubscriptions).toHaveBeenCalled();
    expect(useAuthStore.getState().entitlement).toEqual(premiumEntitlement);
    expect(screen.getByText('Restored 1 purchase.')).toBeTruthy();
  });

  it('handles no restored purchases, pending purchases, and unavailable billing during restore', async () => {
    mockRestoreSubscriptions.mockResolvedValueOnce({
      available: true,
      entitlement: freeEntitlement,
      restoredCount: 0,
    });
    const screen = await renderLoadedScreen();

    await act(async () => {
      fireEvent.press(screen.getByText('Restore purchases'));
    });
    expect(screen.getByText('No active purchases were found.')).toBeTruthy();

    mockRestoreSubscriptions.mockResolvedValueOnce({
      available: true,
      entitlement: freeEntitlement,
      restoredCount: 0,
      pendingCount: 2,
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Restore purchases'));
    });
    expect(screen.getByText('2 purchases are still pending in Google Play.')).toBeTruthy();

    mockRestoreSubscriptions.mockResolvedValueOnce({
      available: false,
      reason: 'unsupported_platform',
      message: 'Google Play subscriptions are only available on Android.',
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Restore purchases'));
    });
    expect(screen.getByText('Google Play billing is unavailable on this device.')).toBeTruthy();
  });

  it('removes purchase listeners on unmount', async () => {
    const screen = await renderLoadedScreen();

    screen.unmount();

    expect(mockRemoveListener).toHaveBeenCalled();
  });
});
