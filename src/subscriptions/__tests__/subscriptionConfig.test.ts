import { Platform } from 'react-native';

import {
  ANNUAL_MONTHLY_EQUIVALENT_ILS,
  ANNUAL_SAVINGS_ILS,
  FALLBACK_PLANS,
  PREMIUM_ENTITLEMENT_ID,
  getRevenueCatApiKey,
  getRenewalDisclosureKey,
  isSubscriptionGateEnabled,
} from '../subscriptionConfig';

describe('subscriptionConfig', () => {
  it('defines the approved entitlement, prices, trial, and annual savings', () => {
    expect(PREMIUM_ENTITLEMENT_ID).toBe('premium');
    expect(FALLBACK_PLANS.annual).toMatchObject({
      productId: 'gofit_premium_annual',
      priceIls: 150,
      trialDays: 3,
      selectedByDefault: true,
    });
    expect(FALLBACK_PLANS.monthly).toMatchObject({
      productId: 'gofit_premium_monthly',
      priceIls: 15,
      trialDays: 3,
    });
    expect(ANNUAL_SAVINGS_ILS).toBe(30);
    expect(ANNUAL_MONTHLY_EQUIVALENT_ILS).toBe(12.5);
    expect(Object.isFrozen(FALLBACK_PLANS)).toBe(true);
    expect(Object.isFrozen(FALLBACK_PLANS.annual)).toBe(true);
    expect(Object.isFrozen(FALLBACK_PLANS.monthly)).toBe(true);
  });

  it('selects the public RevenueCat key for the runtime platform', () => {
    const original = Platform.OS;

    try {
      Object.defineProperty(Platform, 'OS', { value: 'android' });
      expect(getRevenueCatApiKey({ apple: 'appl_key', google: 'goog_key' })).toBe('goog_key');
      expect(getRevenueCatApiKey({ apple: 'appl_key', google: '   ' })).toBeUndefined();

      Object.defineProperty(Platform, 'OS', { value: 'ios' });
      expect(getRevenueCatApiKey({ apple: 'appl_key', google: 'goog_key' })).toBe('appl_key');
      expect(getRevenueCatApiKey({ apple: '', google: 'goog_key' })).toBeUndefined();

      Object.defineProperty(Platform, 'OS', { value: 'web' });
      expect(getRevenueCatApiKey({ apple: 'appl_key', google: 'goog_key' })).toBeUndefined();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: original });
    }
  });

  it('maps each plan to a distinct auto-renewal disclosure', () => {
    expect(getRenewalDisclosureKey('annual')).toBe('subscription.renewalAnnual');
    expect(getRenewalDisclosureKey('monthly')).toBe('subscription.renewalMonthly');
  });

  it('disables the subscription gate only for an explicit boolean false', () => {
    expect(isSubscriptionGateEnabled({ subscriptionGateEnabled: false })).toBe(false);
    expect(isSubscriptionGateEnabled({ subscriptionGateEnabled: true })).toBe(true);
    expect(isSubscriptionGateEnabled({ subscriptionGateEnabled: 'false' })).toBe(true);
    expect(isSubscriptionGateEnabled({})).toBe(true);
    expect(isSubscriptionGateEnabled(undefined)).toBe(true);
    expect(isSubscriptionGateEnabled(null)).toBe(true);
  });
});
