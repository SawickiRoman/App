import type { ConfigContext } from 'expo/config';

import createConfig from '../app.config';

describe('Expo native build configuration', () => {
  it('preserves Android API 26 as the minimum SDK during clean prebuilds', () => {
    const config = createConfig({
      config: { name: 'GoFit', slug: 'gofit' },
    } as ConfigContext);

    expect(config.plugins).toContainEqual([
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
        },
      },
    ]);
  });

  it('declares the Android Play Billing permission for subscription purchases', () => {
    const config = createConfig({
      config: { name: 'GoFit', slug: 'gofit' },
    } as ConfigContext);

    expect(config.android?.permissions).toContain('com.android.vending.BILLING');
  });

  it('exposes platform-specific RevenueCat public SDK keys', () => {
    const originalAppleKey = process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY;
    const originalGoogleKey = process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY;

    try {
      process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY = 'appl_test';
      process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY = 'goog_test';

      const config = createConfig({
        config: { name: 'GoFit', slug: 'gofit' },
      } as ConfigContext);

      expect(config.extra).toMatchObject({
        revenueCatAppleApiKey: 'appl_test',
        revenueCatGoogleApiKey: 'goog_test',
      });
      expect(config.plugins).toContain('./plugins/withPurchaseSafeLaunchMode');
    } finally {
      if (originalAppleKey === undefined) {
        delete process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY;
      } else {
        process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY = originalAppleKey;
      }

      if (originalGoogleKey === undefined) {
        delete process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY;
      } else {
        process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY = originalGoogleKey;
      }
    }
  });
});
