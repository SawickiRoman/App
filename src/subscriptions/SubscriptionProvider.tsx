import React from 'react';
import { AppState } from 'react-native';

import { FALLBACK_PLANS } from './subscriptionConfig';
import type {
  SubscriptionGateway,
  SubscriptionPlan,
  SubscriptionPlanId,
  SubscriptionSnapshot,
} from './subscriptionGateway';

export type SubscriptionStatus = 'idle' | 'checking' | 'active' | 'inactive' | 'unavailable';
export type SubscriptionBusyAction = 'purchase' | 'restore' | null;

export interface SubscriptionContextValue {
  status: SubscriptionStatus;
  plans: Record<SubscriptionPlanId, SubscriptionPlan>;
  busyAction: SubscriptionBusyAction;
  errorKey: string | null;
  developmentBypassActive: boolean;
  canUseDevelopmentBypass: boolean;
  purchase(planId: SubscriptionPlanId): Promise<void>;
  restore(): Promise<void>;
  retry(): Promise<void>;
  bypassForDevelopment(): void;
}

interface SubscriptionProviderProps {
  children: React.ReactNode;
  gateway: SubscriptionGateway;
  userId?: string | null;
  allowDevelopmentBypass?: boolean;
}

const SubscriptionContext = React.createContext<SubscriptionContextValue | null>(null);
const STABLE_ERROR_KEYS = new Set([
  'subscription.errorUnavailable',
  'subscription.errorPurchaseUnconfirmed',
  'subscription.errorRestoreNotFound',
  'subscription.errorGeneric',
]);

function statusFromSnapshot(snapshot: SubscriptionSnapshot): SubscriptionStatus {
  return snapshot.availability;
}

function errorKeyFromStatus(status: SubscriptionStatus): string | null {
  return status === 'unavailable' ? 'subscription.errorUnavailable' : null;
}

export function SubscriptionProvider({
  children,
  gateway,
  userId,
  allowDevelopmentBypass = __DEV__,
}: SubscriptionProviderProps) {
  const [status, setStatus] = React.useState<SubscriptionStatus>(userId ? 'checking' : 'idle');
  const [plans, setPlans] =
    React.useState<Record<SubscriptionPlanId, SubscriptionPlan>>(FALLBACK_PLANS);
  const [busyAction, setBusyAction] = React.useState<SubscriptionBusyAction>(null);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [developmentBypassActive, setDevelopmentBypassActive] = React.useState(false);
  const requestIdRef = React.useRef(0);
  const userIdRef = React.useRef<string | null>(userId ?? null);
  const identifiedUserIdRef = React.useRef<string | null>(null);
  const appStateRef = React.useRef(AppState.currentState);
  const busyActionRef = React.useRef<SubscriptionBusyAction>(null);
  const busyRequestIdRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    userIdRef.current = userId ?? null;
  }, [userId]);

  const applySnapshot = React.useCallback((snapshot: SubscriptionSnapshot) => {
    const nextStatus = statusFromSnapshot(snapshot);
    setPlans(snapshot.plans);
    setStatus(nextStatus);
    setErrorKey(errorKeyFromStatus(nextStatus));
  }, []);

  const setBusy = React.useCallback(
    (action: SubscriptionBusyAction, requestId: number | null = null) => {
      busyActionRef.current = action;
      busyRequestIdRef.current = action ? requestId : null;
      setBusyAction(action);
    },
    [],
  );

  const isCurrentRequest = React.useCallback(
    (requestId: number, expectedUserId: string | null) =>
      requestIdRef.current === requestId && userIdRef.current === expectedUserId,
    [],
  );

  const stablePurchaseErrorKey = React.useCallback((error: unknown) => {
    if (error instanceof Error && STABLE_ERROR_KEYS.has(error.message)) {
      return error.message;
    }
    return 'subscription.errorGeneric';
  }, []);

  const refresh = React.useCallback(
    async (expectedUserId: string) => {
      const requestId = ++requestIdRef.current;
      setStatus((current) => (current === 'active' ? current : 'checking'));
      setErrorKey(null);

      try {
        const snapshot = await gateway.getSnapshot();
        if (!isCurrentRequest(requestId, expectedUserId)) {
          return;
        }
        applySnapshot(snapshot);
      } catch {
        if (!isCurrentRequest(requestId, expectedUserId)) {
          return;
        }
        setStatus('unavailable');
        setErrorKey('subscription.errorUnavailable');
      }
    },
    [applySnapshot, gateway, isCurrentRequest],
  );

  React.useEffect(() => {
    const currentUserId = userId ?? null;
    const requestId = ++requestIdRef.current;
    setDevelopmentBypassActive(false);
    setBusy(null);

    if (!currentUserId) {
      setStatus('idle');
      setPlans(FALLBACK_PLANS);
      setErrorKey(null);
      identifiedUserIdRef.current = null;
      void gateway.reset().catch(() => undefined);
      return undefined;
    }

    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    setStatus('checking');
    setErrorKey(null);

    void (async () => {
      try {
        await gateway.identify(currentUserId);
        if (cancelled || !isCurrentRequest(requestId, currentUserId)) {
          return;
        }
        identifiedUserIdRef.current = currentUserId;

        unsubscribe = gateway.subscribe((snapshot) => {
          if (userIdRef.current === currentUserId) {
            applySnapshot(snapshot);
          }
        });

        const snapshot = await gateway.getSnapshot();
        if (cancelled || !isCurrentRequest(requestId, currentUserId)) {
          return;
        }
        applySnapshot(snapshot);
      } catch {
        if (cancelled || !isCurrentRequest(requestId, currentUserId)) {
          return;
        }
        setStatus('unavailable');
        setErrorKey('subscription.errorUnavailable');
      }
    })();

    return () => {
      cancelled = true;
      if (identifiedUserIdRef.current === currentUserId) {
        identifiedUserIdRef.current = null;
      }
      unsubscribe?.();
    };
  }, [applySnapshot, gateway, isCurrentRequest, setBusy, userId]);

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;
      const currentUserId = userIdRef.current;
      if (
        nextState === 'active' &&
        previousState !== 'active' &&
        currentUserId &&
        identifiedUserIdRef.current === currentUserId
      ) {
        void refresh(currentUserId);
      }
    });

    return () => subscription.remove();
  }, [refresh]);

  const purchase = React.useCallback(
    async (planId: SubscriptionPlanId) => {
      if (busyActionRef.current !== null) {
        return;
      }

      const expectedUserId = userIdRef.current;
      const requestId = ++requestIdRef.current;
      setBusy('purchase', requestId);
      setErrorKey(null);
      try {
        const result = await gateway.purchase(planId);
        if (!isCurrentRequest(requestId, expectedUserId)) {
          return;
        }
        if (result.status !== 'cancelled') {
          applySnapshot(result.snapshot);
          if (result.status !== 'active') {
            setErrorKey('subscription.errorPurchaseUnconfirmed');
          }
        }
      } catch (error) {
        if (isCurrentRequest(requestId, expectedUserId)) {
          setErrorKey(stablePurchaseErrorKey(error));
        }
      } finally {
        if (isCurrentRequest(requestId, expectedUserId)) {
          setBusy(null);
        } else if (busyActionRef.current === 'purchase' && busyRequestIdRef.current === requestId) {
          setBusy(null);
        }
      }
    },
    [applySnapshot, gateway, isCurrentRequest, setBusy, stablePurchaseErrorKey],
  );

  const restore = React.useCallback(async () => {
    if (busyActionRef.current !== null) {
      return;
    }

    const expectedUserId = userIdRef.current;
    const requestId = ++requestIdRef.current;
    setBusy('restore', requestId);
    setErrorKey(null);
    try {
      const result = await gateway.restore();
      if (!isCurrentRequest(requestId, expectedUserId)) {
        return;
      }
      if (result.status !== 'cancelled') {
        applySnapshot(result.snapshot);
        if (result.status !== 'active') {
          setErrorKey('subscription.errorRestoreNotFound');
        }
      }
    } catch {
      if (isCurrentRequest(requestId, expectedUserId)) {
        setErrorKey('subscription.errorGeneric');
      }
    } finally {
      if (isCurrentRequest(requestId, expectedUserId)) {
        setBusy(null);
      } else if (busyActionRef.current === 'restore' && busyRequestIdRef.current === requestId) {
        setBusy(null);
      }
    }
  }, [applySnapshot, gateway, isCurrentRequest, setBusy]);

  const retry = React.useCallback(async () => {
    const currentUserId = userIdRef.current;
    if (currentUserId) {
      await refresh(currentUserId);
    }
  }, [refresh]);

  const bypassForDevelopment = React.useCallback(() => {
    if (!allowDevelopmentBypass) {
      return;
    }
    setDevelopmentBypassActive(true);
    setStatus('active');
    setErrorKey(null);
  }, [allowDevelopmentBypass]);

  const value = React.useMemo<SubscriptionContextValue>(
    () => ({
      status,
      plans,
      busyAction,
      errorKey,
      developmentBypassActive,
      canUseDevelopmentBypass: allowDevelopmentBypass,
      purchase,
      restore,
      retry,
      bypassForDevelopment,
    }),
    [
      allowDevelopmentBypass,
      busyAction,
      bypassForDevelopment,
      developmentBypassActive,
      errorKey,
      plans,
      purchase,
      restore,
      retry,
      status,
    ],
  );

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription(): SubscriptionContextValue {
  const context = React.useContext(SubscriptionContext);
  if (!context) {
    throw new Error('useSubscription must be used inside SubscriptionProvider');
  }
  return context;
}
