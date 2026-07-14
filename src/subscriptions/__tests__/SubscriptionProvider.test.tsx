import React from 'react';
import { AppState, Text, TouchableOpacity, View } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { FALLBACK_PLANS } from '../subscriptionConfig';
import { SubscriptionProvider, useSubscription } from '../SubscriptionProvider';
import type {
  SubscriptionActionResult,
  SubscriptionGateway,
  SubscriptionPlanId,
  SubscriptionSnapshot,
} from '../subscriptionGateway';

const activeSnapshot: SubscriptionSnapshot = {
  availability: 'active',
  plans: FALLBACK_PLANS,
};
const inactiveSnapshot: SubscriptionSnapshot = {
  availability: 'inactive',
  plans: FALLBACK_PLANS,
};
const unavailableSnapshot: SubscriptionSnapshot = {
  availability: 'unavailable',
  plans: FALLBACK_PLANS,
};

class Deferred<T> {
  promise: Promise<T>;
  resolve!: (value: T) => void;
  reject!: (error: unknown) => void;

  constructor() {
    this.promise = new Promise<T>((resolve, reject) => {
      this.resolve = resolve;
      this.reject = reject;
    });
  }
}

class FakeGateway implements SubscriptionGateway {
  identify = jest.fn(async (_userId: string) => undefined);
  reset = jest.fn(async () => undefined);
  getSnapshot = jest.fn(async () => this.snapshot);
  purchase = jest.fn(async (_planId: SubscriptionPlanId) => this.purchaseResult);
  restore = jest.fn(async () => this.restoreResult);
  listeners = new Set<(snapshot: SubscriptionSnapshot) => void>();
  snapshot = inactiveSnapshot;
  purchaseResult: SubscriptionActionResult = { status: 'active', snapshot: activeSnapshot };
  restoreResult: SubscriptionActionResult = { status: 'active', snapshot: activeSnapshot };
  unsubscribe = jest.fn();

  subscribe(listener: (snapshot: SubscriptionSnapshot) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      this.unsubscribe();
    };
  }

  emit(snapshot: SubscriptionSnapshot) {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

const removeAppStateListener = jest.fn();
let appStateHandler: ((state: string) => void) | null = null;

function Harness() {
  const subscription = useSubscription();

  return (
    <View>
      <Text testID="status">{subscription.status}</Text>
      <Text testID="busyAction">{subscription.busyAction ?? 'none'}</Text>
      <Text testID="errorKey">{subscription.errorKey ?? 'none'}</Text>
      <Text testID="developmentBypassActive">
        {subscription.developmentBypassActive ? 'yes' : 'no'}
      </Text>
      <Text testID="canUseDevelopmentBypass">
        {subscription.canUseDevelopmentBypass ? 'yes' : 'no'}
      </Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => subscription.purchase('annual')}>
        <Text>purchase</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" onPress={() => subscription.restore()}>
        <Text>restore</Text>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => {
          void subscription.purchase('annual');
          void subscription.restore();
        }}
      >
        <Text>purchase and restore</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" onPress={() => subscription.retry()}>
        <Text>retry</Text>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => subscription.bypassForDevelopment()}
      >
        <Text>bypass</Text>
      </TouchableOpacity>
    </View>
  );
}

function renderProvider({
  gateway = new FakeGateway(),
  userId = 'uid-1',
  allowDevelopmentBypass = false,
}: {
  gateway?: FakeGateway;
  userId?: string | null;
  allowDevelopmentBypass?: boolean;
} = {}) {
  const screen = render(
    <SubscriptionProvider
      gateway={gateway}
      userId={userId}
      allowDevelopmentBypass={allowDevelopmentBypass}
    >
      <Harness />
    </SubscriptionProvider>,
  );

  return { ...screen, gateway };
}

beforeEach(() => {
  jest.clearAllMocks();
  appStateHandler = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
    appStateHandler = handler as (state: string) => void;
    return { remove: removeAppStateListener };
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('SubscriptionProvider', () => {
  it('stays idle and does not initialize without an onboarded user ID', () => {
    const { gateway, getByTestId } = renderProvider({ userId: null });

    expect(getByTestId('status').props.children).toBe('idle');
    expect(gateway.identify).not.toHaveBeenCalled();
    expect(gateway.getSnapshot).not.toHaveBeenCalled();
  });

  it('identifies the user before loading subscription state', async () => {
    const gateway = new FakeGateway();
    const calls: string[] = [];
    gateway.identify.mockImplementation(async () => {
      calls.push('identify');
    });
    gateway.getSnapshot.mockImplementation(async () => {
      calls.push('snapshot');
      return inactiveSnapshot;
    });

    renderProvider({ gateway });

    await waitFor(() => expect(calls).toEqual(['identify', 'snapshot']));
  });

  it('shows active only when premium is active', async () => {
    const gateway = new FakeGateway();
    gateway.snapshot = activeSnapshot;

    const { getByTestId, rerender } = renderProvider({ gateway });

    await waitFor(() => expect(getByTestId('status').props.children).toBe('active'));

    gateway.snapshot = inactiveSnapshot;
    rerender(
      <SubscriptionProvider gateway={gateway} userId="uid-2" allowDevelopmentBypass={false}>
        <Harness />
      </SubscriptionProvider>,
    );

    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));
  });

  it('refreshes when the app returns to the foreground', async () => {
    const gateway = new FakeGateway();
    const { getByTestId } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));
    gateway.snapshot = activeSnapshot;

    await act(async () => {
      appStateHandler?.('background');
      appStateHandler?.('active');
    });

    await waitFor(() => expect(getByTestId('status').props.children).toBe('active'));
    expect(gateway.getSnapshot).toHaveBeenCalledTimes(2);
  });

  it('refreshes only on transitions into active after identity is ready', async () => {
    const gateway = new FakeGateway();
    const identify = new Deferred<undefined>();
    gateway.identify.mockReturnValue(identify.promise);
    const { getByTestId } = renderProvider({ gateway });

    await act(async () => {
      appStateHandler?.('active');
    });
    expect(gateway.getSnapshot).not.toHaveBeenCalled();

    await act(async () => {
      identify.resolve(undefined);
      await identify.promise;
    });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    await act(async () => {
      appStateHandler?.('active');
    });
    expect(gateway.getSnapshot).toHaveBeenCalledTimes(1);

    await act(async () => {
      appStateHandler?.('background');
      appStateHandler?.('active');
    });
    expect(gateway.getSnapshot).toHaveBeenCalledTimes(2);
  });

  it('applies customer-info listener updates', async () => {
    const { gateway, getByTestId } = renderProvider();
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    act(() => gateway.emit(activeSnapshot));

    expect(getByTestId('status').props.children).toBe('active');
  });

  it('ignores a stale first user request after the UID changes', async () => {
    const gateway = new FakeGateway();
    const firstSnapshot = new Deferred<SubscriptionSnapshot>();
    gateway.getSnapshot
      .mockReturnValueOnce(firstSnapshot.promise)
      .mockResolvedValueOnce(activeSnapshot);

    const { getByTestId, rerender } = renderProvider({ gateway, userId: 'uid-1' });
    await waitFor(() => expect(gateway.getSnapshot).toHaveBeenCalledTimes(1));

    rerender(
      <SubscriptionProvider gateway={gateway} userId="uid-2" allowDevelopmentBypass={false}>
        <Harness />
      </SubscriptionProvider>,
    );

    await waitFor(() => expect(getByTestId('status').props.children).toBe('active'));
    await act(async () => {
      firstSnapshot.resolve(inactiveSnapshot);
      await firstSnapshot.promise;
    });

    expect(getByTestId('status').props.children).toBe('active');
  });

  it('uses one busy guard for purchase and restore', async () => {
    const gateway = new FakeGateway();
    const purchase = new Deferred<SubscriptionActionResult>();
    gateway.purchase.mockReturnValue(purchase.promise);
    const { getByTestId, getByText } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('purchase'));
    fireEvent.press(getByText('restore'));

    expect(getByTestId('busyAction').props.children).toBe('purchase');
    expect(gateway.purchase).toHaveBeenCalledTimes(1);
    expect(gateway.restore).not.toHaveBeenCalled();

    await act(async () => {
      purchase.resolve({ status: 'active', snapshot: activeSnapshot });
      await purchase.promise;
    });
  });

  it('uses a synchronous busy guard for same-render purchase and restore calls', async () => {
    const gateway = new FakeGateway();
    const purchase = new Deferred<SubscriptionActionResult>();
    gateway.purchase.mockReturnValue(purchase.promise);
    const { getByText, getByTestId } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('purchase and restore'));

    expect(gateway.purchase).toHaveBeenCalledTimes(1);
    expect(gateway.restore).not.toHaveBeenCalled();

    await act(async () => {
      purchase.resolve({ status: 'active', snapshot: activeSnapshot });
      await purchase.promise;
    });
  });

  it('ignores stale purchase results after the UID changes', async () => {
    const gateway = new FakeGateway();
    const purchase = new Deferred<SubscriptionActionResult>();
    gateway.purchase.mockReturnValue(purchase.promise);
    const { getByText, getByTestId, rerender } = renderProvider({ gateway, userId: 'uid-1' });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('purchase'));
    rerender(
      <SubscriptionProvider gateway={gateway} userId="uid-2" allowDevelopmentBypass={false}>
        <Harness />
      </SubscriptionProvider>,
    );
    await waitFor(() => expect(gateway.identify).toHaveBeenCalledWith('uid-2'));

    await act(async () => {
      purchase.resolve({ status: 'active', snapshot: activeSnapshot });
      await purchase.promise;
    });

    expect(getByTestId('status').props.children).toBe('inactive');
    expect(getByTestId('busyAction').props.children).toBe('none');
  });

  it('ignores stale restore results after the UID changes and clears busy state', async () => {
    const gateway = new FakeGateway();
    const restore = new Deferred<SubscriptionActionResult>();
    gateway.restore.mockReturnValue(restore.promise);
    const { getByText, getByTestId, rerender } = renderProvider({ gateway, userId: 'uid-1' });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('restore'));
    rerender(
      <SubscriptionProvider gateway={gateway} userId="uid-2" allowDevelopmentBypass={false}>
        <Harness />
      </SubscriptionProvider>,
    );
    await waitFor(() => expect(gateway.identify).toHaveBeenCalledWith('uid-2'));

    await act(async () => {
      restore.resolve({ status: 'active', snapshot: activeSnapshot });
      await restore.promise;
    });

    expect(getByTestId('status').props.children).toBe('inactive');
    expect(getByTestId('busyAction').props.children).toBe('none');
  });

  it('clears busy state when refresh invalidates an in-flight purchase', async () => {
    const gateway = new FakeGateway();
    const purchase = new Deferred<SubscriptionActionResult>();
    gateway.purchase.mockReturnValue(purchase.promise);
    const { getByText, getByTestId } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('purchase'));
    await act(async () => {
      appStateHandler?.('background');
      appStateHandler?.('active');
    });
    await waitFor(() => expect(gateway.getSnapshot).toHaveBeenCalledTimes(2));

    await act(async () => {
      purchase.resolve({ status: 'active', snapshot: activeSnapshot });
      await purchase.promise;
    });

    expect(getByTestId('status').props.children).toBe('inactive');
    expect(getByTestId('busyAction').props.children).toBe('none');
  });

  it('clears busy state when refresh invalidates an in-flight restore', async () => {
    const gateway = new FakeGateway();
    const restore = new Deferred<SubscriptionActionResult>();
    gateway.restore.mockReturnValue(restore.promise);
    const { getByText, getByTestId } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('restore'));
    await act(async () => {
      appStateHandler?.('background');
      appStateHandler?.('active');
    });
    await waitFor(() => expect(gateway.getSnapshot).toHaveBeenCalledTimes(2));

    await act(async () => {
      restore.resolve({ status: 'active', snapshot: activeSnapshot });
      await restore.promise;
    });

    expect(getByTestId('status').props.children).toBe('inactive');
    expect(getByTestId('busyAction').props.children).toBe('none');
  });

  it('does not let an old stale purchase clear a newer purchase busy state', async () => {
    const gateway = new FakeGateway();
    const oldPurchase = new Deferred<SubscriptionActionResult>();
    const newPurchase = new Deferred<SubscriptionActionResult>();
    gateway.purchase
      .mockReturnValueOnce(oldPurchase.promise)
      .mockReturnValueOnce(newPurchase.promise);
    const { getByText, getByTestId, rerender } = renderProvider({ gateway, userId: 'uid-1' });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('purchase'));
    rerender(
      <SubscriptionProvider gateway={gateway} userId="uid-2" allowDevelopmentBypass={false}>
        <Harness />
      </SubscriptionProvider>,
    );
    await waitFor(() => expect(getByTestId('busyAction').props.children).toBe('none'));
    fireEvent.press(getByText('purchase'));
    expect(getByTestId('busyAction').props.children).toBe('purchase');

    await act(async () => {
      oldPurchase.resolve({ status: 'active', snapshot: activeSnapshot });
      await oldPurchase.promise;
    });

    expect(getByTestId('busyAction').props.children).toBe('purchase');

    await act(async () => {
      newPurchase.resolve({ status: 'active', snapshot: activeSnapshot });
      await newPurchase.promise;
    });
  });

  it('does not let an old stale restore clear a newer restore busy state', async () => {
    const gateway = new FakeGateway();
    const oldRestore = new Deferred<SubscriptionActionResult>();
    const newRestore = new Deferred<SubscriptionActionResult>();
    gateway.restore.mockReturnValueOnce(oldRestore.promise).mockReturnValueOnce(newRestore.promise);
    const { getByText, getByTestId, rerender } = renderProvider({ gateway, userId: 'uid-1' });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    fireEvent.press(getByText('restore'));
    rerender(
      <SubscriptionProvider gateway={gateway} userId="uid-2" allowDevelopmentBypass={false}>
        <Harness />
      </SubscriptionProvider>,
    );
    await waitFor(() => expect(getByTestId('busyAction').props.children).toBe('none'));
    fireEvent.press(getByText('restore'));
    expect(getByTestId('busyAction').props.children).toBe('restore');

    await act(async () => {
      oldRestore.resolve({ status: 'active', snapshot: activeSnapshot });
      await oldRestore.promise;
    });

    expect(getByTestId('busyAction').props.children).toBe('restore');

    await act(async () => {
      newRestore.resolve({ status: 'active', snapshot: activeSnapshot });
      await newRestore.promise;
    });
  });

  it('maps unexpected purchase errors to a stable generic error key', async () => {
    const gateway = new FakeGateway();
    gateway.purchase.mockRejectedValue(new Error('raw-store-secret'));
    const { getByText, getByTestId } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    await act(async () => {
      fireEvent.press(getByText('purchase'));
    });

    expect(getByTestId('errorKey').props.children).toBe('subscription.errorGeneric');
  });

  it('keeps the gate after a cancelled purchase', async () => {
    const gateway = new FakeGateway();
    gateway.purchaseResult = { status: 'cancelled' };
    const { getByTestId, getByText } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    await act(async () => {
      fireEvent.press(getByText('purchase'));
    });

    expect(getByTestId('status').props.children).toBe('inactive');
    expect(getByTestId('errorKey').props.children).toBe('none');
  });

  it('clears the gate after active purchase or restore', async () => {
    const gateway = new FakeGateway();
    const { getByTestId, getByText } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    await act(async () => {
      fireEvent.press(getByText('purchase'));
    });
    expect(getByTestId('status').props.children).toBe('active');

    gateway.snapshot = inactiveSnapshot;
    await act(async () => {
      fireEvent.press(getByText('restore'));
    });
    expect(getByTestId('status').props.children).toBe('active');
  });

  it('reports unavailable and supports retry', async () => {
    const gateway = new FakeGateway();
    gateway.snapshot = unavailableSnapshot;
    const { getByTestId, getByText } = renderProvider({ gateway });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('unavailable'));
    expect(getByTestId('errorKey').props.children).toBe('subscription.errorUnavailable');

    gateway.snapshot = activeSnapshot;
    await act(async () => {
      fireEvent.press(getByText('retry'));
    });

    expect(getByTestId('status').props.children).toBe('active');
  });

  it('allows an in-memory bypass only when allowDevelopmentBypass is true', async () => {
    const { getByTestId, getByText, rerender, gateway } = renderProvider({
      allowDevelopmentBypass: false,
    });
    await waitFor(() => expect(getByTestId('status').props.children).toBe('inactive'));

    act(() => fireEvent.press(getByText('bypass')));
    expect(getByTestId('developmentBypassActive').props.children).toBe('no');

    rerender(
      <SubscriptionProvider gateway={gateway} userId="uid-1" allowDevelopmentBypass>
        <Harness />
      </SubscriptionProvider>,
    );
    act(() => fireEvent.press(getByText('bypass')));

    expect(getByTestId('status').props.children).toBe('active');
    expect(getByTestId('developmentBypassActive').props.children).toBe('yes');
  });

  it('resets the gateway when the user ID is cleared', async () => {
    const { gateway, rerender } = renderProvider();
    await waitFor(() => expect(gateway.identify).toHaveBeenCalledWith('uid-1'));

    rerender(
      <SubscriptionProvider gateway={gateway} userId={null} allowDevelopmentBypass={false}>
        <Harness />
      </SubscriptionProvider>,
    );

    await waitFor(() => expect(gateway.reset).toHaveBeenCalledTimes(1));
    expect(gateway.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
