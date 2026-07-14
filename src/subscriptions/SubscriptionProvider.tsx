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

  React.useEffect(() => {
    userIdRef.current = userId ?? null;
  }, [userId]);

  const applySnapshot = React.useCallback((snapshot: SubscriptionSnapshot) => {
    const nextStatus = statusFromSnapshot(snapshot);
    setPlans(snapshot.plans);
    setStatus(nextStatus);
    setErrorKey(errorKeyFromStatus(nextStatus));
  }, []);

  const refresh = React.useCallback(
    async (expectedUserId: string) => {
      const requestId = ++requestIdRef.current;
      setStatus((current) => (current === 'active' ? current : 'checking'));
      setErrorKey(null);

      try {
        const snapshot = await gateway.getSnapshot();
        if (requestIdRef.current !== requestId || userIdRef.current !== expectedUserId) {
          return;
        }
        applySnapshot(snapshot);
      } catch {
        if (requestIdRef.current !== requestId || userIdRef.current !== expectedUserId) {
          return;
        }
        setStatus('unavailable');
        setErrorKey('subscription.errorUnavailable');
      }
    },
    [applySnapshot, gateway],
  );

  React.useEffect(() => {
    const currentUserId = userId ?? null;
    const requestId = ++requestIdRef.current;
    setDevelopmentBypassActive(false);

    if (!currentUserId) {
      setStatus('idle');
      setPlans(FALLBACK_PLANS);
      setErrorKey(null);
      setBusyAction(null);
      void gateway.reset();
      return undefined;
    }

    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    setStatus('checking');
    setErrorKey(null);

    void (async () => {
      try {
        await gateway.identify(currentUserId);
        if (
          cancelled ||
          requestIdRef.current !== requestId ||
          userIdRef.current !== currentUserId
        ) {
          return;
        }

        unsubscribe = gateway.subscribe((snapshot) => {
          if (userIdRef.current === currentUserId) {
            applySnapshot(snapshot);
          }
        });

        const snapshot = await gateway.getSnapshot();
        if (
          cancelled ||
          requestIdRef.current !== requestId ||
          userIdRef.current !== currentUserId
        ) {
          return;
        }
        applySnapshot(snapshot);
      } catch {
        if (
          cancelled ||
          requestIdRef.current !== requestId ||
          userIdRef.current !== currentUserId
        ) {
          return;
        }
        setStatus('unavailable');
        setErrorKey('subscription.errorUnavailable');
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [applySnapshot, gateway, userId]);

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const currentUserId = userIdRef.current;
      if (nextState === 'active' && currentUserId) {
        void refresh(currentUserId);
      }
    });

    return () => subscription.remove();
  }, [refresh]);

  const purchase = React.useCallback(
    async (planId: SubscriptionPlanId) => {
      if (busyAction !== null) {
        return;
      }

      setBusyAction('purchase');
      setErrorKey(null);
      try {
        const result = await gateway.purchase(planId);
        if (result.status !== 'cancelled') {
          applySnapshot(result.snapshot);
          if (result.status !== 'active') {
            setErrorKey('subscription.errorPurchaseUnconfirmed');
          }
        }
      } catch (error) {
        setErrorKey(error instanceof Error ? error.message : 'subscription.errorGeneric');
      } finally {
        setBusyAction(null);
      }
    },
    [applySnapshot, busyAction, gateway],
  );

  const restore = React.useCallback(async () => {
    if (busyAction !== null) {
      return;
    }

    setBusyAction('restore');
    setErrorKey(null);
    try {
      const result = await gateway.restore();
      if (result.status !== 'cancelled') {
        applySnapshot(result.snapshot);
        if (result.status !== 'active') {
          setErrorKey('subscription.errorRestoreNotFound');
        }
      }
    } catch {
      setErrorKey('subscription.errorGeneric');
    } finally {
      setBusyAction(null);
    }
  }, [applySnapshot, busyAction, gateway]);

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
