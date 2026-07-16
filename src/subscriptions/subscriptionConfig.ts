import { Platform } from 'react-native';

import type { SubscriptionPlanId } from './subscriptionGateway';

export const PREMIUM_ENTITLEMENT_ID = 'premium';
export const ANNUAL_PRODUCT_ID = 'gofit_premium_annual';
export const MONTHLY_PRODUCT_ID = 'gofit_premium_monthly';
export const TRIAL_DAYS = 3;
export const ANNUAL_PRICE_ILS = 150;
export const MONTHLY_PRICE_ILS = 15;
export const ANNUAL_SAVINGS_ILS = 12 * MONTHLY_PRICE_ILS - ANNUAL_PRICE_ILS;
export const ANNUAL_MONTHLY_EQUIVALENT_ILS = 12.5;

export const FALLBACK_PLANS = Object.freeze({
  annual: Object.freeze({
    id: 'annual',
    productId: ANNUAL_PRODUCT_ID,
    localizedPrice: '₪150.00',
    priceIls: ANNUAL_PRICE_ILS,
    trialDays: TRIAL_DAYS,
    availableForPurchase: false,
    selectedByDefault: true,
  }),
  monthly: Object.freeze({
    id: 'monthly',
    productId: MONTHLY_PRODUCT_ID,
    localizedPrice: '₪15.00',
    priceIls: MONTHLY_PRICE_ILS,
    trialDays: TRIAL_DAYS,
    availableForPurchase: false,
  }),
});

export interface RevenueCatPlatformKeys {
  apple?: string;
  google?: string;
}

export interface SubscriptionRuntimeExtra {
  subscriptionGateEnabled?: unknown;
}

export function isSubscriptionGateEnabled(extra?: SubscriptionRuntimeExtra | null): boolean {
  return extra?.subscriptionGateEnabled !== false;
}

function cleanApiKey(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function getRevenueCatApiKey(keys: RevenueCatPlatformKeys): string | undefined {
  if (Platform.OS === 'ios') {
    return cleanApiKey(keys.apple);
  }

  if (Platform.OS === 'android') {
    return cleanApiKey(keys.google);
  }

  return undefined;
}

export function getRenewalDisclosureKey(planId: SubscriptionPlanId): string {
  return planId === 'annual' ? 'subscription.renewalAnnual' : 'subscription.renewalMonthly';
}
