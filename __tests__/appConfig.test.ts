import type { ConfigContext } from 'expo/config';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

import createConfig from '../app.config';

const appJson = require('../app.json') as { expo: Record<string, unknown> };

function expectCommittedAsset(assetPath: string | undefined): void {
  expect(assetPath).toBeTruthy();
  expect(existsSync(resolve(__dirname, '..', assetPath ?? ''))).toBe(true);
}

describe('Expo native build configuration', () => {
  const originalSubscriptionGateEnabled = process.env.SUBSCRIPTION_GATE_ENABLED;

  afterEach(() => {
    if (originalSubscriptionGateEnabled === undefined) {
      delete process.env.SUBSCRIPTION_GATE_ENABLED;
    } else {
      process.env.SUBSCRIPTION_GATE_ENABLED = originalSubscriptionGateEnabled;
    }
  });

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

  it('keeps the checked-in splash configuration aligned with the generated Expo config', () => {
    const config = createConfig({
      config: { name: 'GoFit', slug: 'gofit' },
    } as ConfigContext);
    const staticExpoConfig = appJson.expo;

    expect(config.name).toBe(staticExpoConfig.name);
    expect(config.slug).toBe(staticExpoConfig.slug);
    expect(config.version).toBe(staticExpoConfig.version);
    expect(config.icon).toBe(staticExpoConfig.icon);
    expect(config.splash).toEqual(staticExpoConfig.splash);
    expect(config.android?.package).toBe(
      (staticExpoConfig.android as { package?: string }).package,
    );
    expect(config.android?.adaptiveIcon).toEqual(
      (staticExpoConfig.android as { adaptiveIcon?: unknown }).adaptiveIcon,
    );
  });

  it('uses the reviewed GoFit splash artwork rather than a technical placeholder', () => {
    const config = createConfig({
      config: { name: 'GoFit', slug: 'gofit' },
    } as ConfigContext);
    const imagePath = config.splash?.image;

    expect(imagePath).toBe('./assets/splash-icon.png');
    expect(imagePath).not.toMatch(/placeholder|template|default/i);

    const absoluteImagePath = resolve(__dirname, '..', imagePath ?? '');
    expect(existsSync(absoluteImagePath)).toBe(true);
    expect(statSync(absoluteImagePath).size).toBeGreaterThan(100_000);
    expect(createHash('sha256').update(readFileSync(absoluteImagePath)).digest('hex')).toBe(
      '64be54c98dfb5ca7cdc8fa5afeb9026fe1f00b9644c21a204e8309c48b6709e1',
    );
  });

  it('ships the configured app and Android adaptive icon assets', () => {
    const config = createConfig({
      config: { name: 'GoFit', slug: 'gofit' },
    } as ConfigContext);

    expect(config.icon).toBe('./assets/icon.png');
    expectCommittedAsset(config.icon);

    expect(config.android?.adaptiveIcon).toMatchObject({
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0F172A',
    });
    expectCommittedAsset(config.android?.adaptiveIcon?.foregroundImage);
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

  it.each([
    ['false', false],
    ['FALSE', true],
    [undefined, true],
  ])('parses SUBSCRIPTION_GATE_ENABLED=%s as %s', (buildValue, expectedEnabled) => {
    if (buildValue === undefined) {
      delete process.env.SUBSCRIPTION_GATE_ENABLED;
    } else {
      process.env.SUBSCRIPTION_GATE_ENABLED = buildValue;
    }

    const config = createConfig({
      config: { name: 'GoFit', slug: 'gofit' },
    } as ConfigContext);

    expect(config.extra?.subscriptionGateEnabled).toBe(expectedEnabled);
  });
});
