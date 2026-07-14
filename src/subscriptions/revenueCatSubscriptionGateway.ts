import Purchases, { PURCHASES_ERROR_CODE } from 'react-native-purchases';

import {
  ANNUAL_PRODUCT_ID,
  FALLBACK_PLANS,
  MONTHLY_PRODUCT_ID,
  PREMIUM_ENTITLEMENT_ID,
} from './subscriptionConfig';
import type {
  SubscriptionActionResult,
  SubscriptionGateway,
  SubscriptionPlan,
  SubscriptionPlanId,
  SubscriptionSnapshot,
} from './subscriptionGateway';

type PurchasesSdk = typeof Purchases;

interface PurchasesProduct {
  identifier?: string;
  priceString?: string;
}

interface PurchasesPackage {
  product?: PurchasesProduct;
}

interface CustomerInfo {
  entitlements?: {
    active?: Record<string, unknown>;
  };
}

interface Offerings {
  current?: {
    availablePackages?: PurchasesPackage[];
  } | null;
}

export interface RevenueCatGatewayOptions {
  apiKey?: string;
  purchases?: PurchasesSdk;
}

const PRODUCT_IDS: Record<SubscriptionPlanId, string> = {
  annual: ANNUAL_PRODUCT_ID,
  monthly: MONTHLY_PRODUCT_ID,
};

function cleanKey(apiKey?: string): string | undefined {
  const trimmed = apiKey?.trim();
  return trimmed ? trimmed : undefined;
}

function hasPremium(customerInfo: CustomerInfo): boolean {
  return Boolean(customerInfo.entitlements?.active?.[PREMIUM_ENTITLEMENT_ID]);
}

function unavailableSnapshot(): SubscriptionSnapshot {
  return {
    availability: 'unavailable',
    plans: FALLBACK_PLANS,
  };
}

function safeStoreError(message = 'subscription.errorGeneric'): Error {
  return new Error(message);
}

export function createRevenueCatSubscriptionGateway(
  options: RevenueCatGatewayOptions,
): SubscriptionGateway {
  const apiKey = cleanKey(options.apiKey);
  const purchases = options.purchases ?? Purchases;
  let configured = false;
  let identifiedUserId: string | null = null;
  let packageCache = new Map<SubscriptionPlanId, PurchasesPackage>();
  const subscribers = new Map<
    (snapshot: SubscriptionSnapshot) => void,
    (customerInfo: CustomerInfo) => void
  >();

  function ensureConfigured(): boolean {
    if (!apiKey) {
      return false;
    }

    if (!configured) {
      purchases.configure({ apiKey });
      configured = true;
    }

    return true;
  }

  function buildPlans(): Record<SubscriptionPlanId, SubscriptionPlan> {
    return {
      annual: {
        ...FALLBACK_PLANS.annual,
        localizedPrice:
          packageCache.get('annual')?.product?.priceString ?? FALLBACK_PLANS.annual.localizedPrice,
        availableForPurchase: packageCache.has('annual'),
      },
      monthly: {
        ...FALLBACK_PLANS.monthly,
        localizedPrice:
          packageCache.get('monthly')?.product?.priceString ??
          FALLBACK_PLANS.monthly.localizedPrice,
        availableForPurchase: packageCache.has('monthly'),
      },
    };
  }

  function snapshotFromCustomerInfo(customerInfo: CustomerInfo): SubscriptionSnapshot {
    return {
      availability: hasPremium(customerInfo) ? 'active' : 'inactive',
      plans: buildPlans(),
    };
  }

  async function refreshPackageCache(): Promise<boolean> {
    const offerings = (await purchases.getOfferings()) as Offerings;
    const nextPackages = new Map<SubscriptionPlanId, PurchasesPackage>();

    for (const candidate of offerings.current?.availablePackages ?? []) {
      const productId = candidate.product?.identifier;
      if (productId === PRODUCT_IDS.annual) {
        nextPackages.set('annual', candidate);
      }
      if (productId === PRODUCT_IDS.monthly) {
        nextPackages.set('monthly', candidate);
      }
    }

    packageCache = nextPackages;
    return true;
  }

  async function refreshSnapshot(customerInfo?: CustomerInfo): Promise<SubscriptionSnapshot> {
    if (!ensureConfigured()) {
      return unavailableSnapshot();
    }

    const customerInfoPromise = customerInfo
      ? Promise.resolve(customerInfo)
      : (purchases.getCustomerInfo() as Promise<CustomerInfo>);
    const packageRefreshPromise = refreshPackageCache();

    const [customerInfoResult] = await Promise.allSettled([
      customerInfoPromise,
      packageRefreshPromise,
    ]);

    if (customerInfoResult.status === 'fulfilled') {
      return snapshotFromCustomerInfo(customerInfoResult.value);
    }

    return unavailableSnapshot();
  }

  function actionResultFromSnapshot(snapshot: SubscriptionSnapshot): SubscriptionActionResult {
    return snapshot.availability === 'active'
      ? { status: 'active', snapshot }
      : { status: 'inactive', snapshot };
  }

  return {
    async identify(userId) {
      if (!ensureConfigured() || identifiedUserId === userId) {
        return;
      }

      try {
        await purchases.logIn(userId);
        identifiedUserId = userId;
      } catch {
        throw safeStoreError();
      }
    },

    async reset() {
      identifiedUserId = null;
      packageCache = new Map();

      if (!configured) {
        return;
      }

      try {
        await purchases.logOut();
      } catch {
        throw safeStoreError();
      }
    },

    getSnapshot: refreshSnapshot,

    async purchase(planId) {
      if (!ensureConfigured()) {
        return { status: 'inactive', snapshot: unavailableSnapshot() };
      }

      const selectedPackage = packageCache.get(planId);
      if (!selectedPackage) {
        throw safeStoreError('subscription.errorUnavailable');
      }

      try {
        const result = (await purchases.purchasePackage(selectedPackage as never)) as {
          customerInfo?: CustomerInfo;
        };
        const snapshot = await refreshSnapshot(result.customerInfo);
        return actionResultFromSnapshot(snapshot);
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR
        ) {
          return { status: 'cancelled' };
        }

        throw safeStoreError();
      }
    },

    async restore() {
      if (!ensureConfigured()) {
        return { status: 'inactive', snapshot: unavailableSnapshot() };
      }

      try {
        const customerInfo = (await purchases.restorePurchases()) as CustomerInfo;
        const snapshot = await refreshSnapshot(customerInfo);
        return actionResultFromSnapshot(snapshot);
      } catch {
        throw safeStoreError();
      }
    },

    subscribe(listener) {
      if (!ensureConfigured()) {
        return () => undefined;
      }

      const sdkListener = (customerInfo: CustomerInfo) => {
        void refreshSnapshot(customerInfo).then(listener);
      };
      subscribers.set(listener, sdkListener);
      purchases.addCustomerInfoUpdateListener(sdkListener as never);

      return () => {
        const registeredListener = subscribers.get(listener);
        if (registeredListener) {
          purchases.removeCustomerInfoUpdateListener(registeredListener as never);
          subscribers.delete(listener);
        }
      };
    },
  };
}
