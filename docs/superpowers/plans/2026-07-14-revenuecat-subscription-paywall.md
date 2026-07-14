# RevenueCat Subscription Paywall Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a mandatory RevenueCat-backed subscription modal above the GoFit application after onboarding, with ₪15 monthly and ₪150 annual auto-renewing plans, a three-day store-authoritative trial, annual selected by default, restore support, and a development-only bypass.

**Architecture:** A store-independent subscription domain and gateway isolate RevenueCat from the React tree. `SubscriptionProvider` owns identity, entitlement, packages, lifecycle refresh, and actions; `SubscriptionGate` blocks the mounted application with an absolute modal overlay, while `RootNavigator` keeps Auth and Onboarding outside the gate. Missing SDK keys or offerings produce a safe unavailable state, and production remains blocked until Phase 2 console/webhook work is complete.

**Tech Stack:** Expo 54, React Native 0.81, TypeScript, RevenueCat `react-native-purchases` 10.4.2, React Context, Jest 30, React Native Testing Library, Expo config plugins.

---

## File Structure

### New files

- `plugins/withPurchaseSafeLaunchMode.js` — preserves Android `singleTop` through Expo prebuild.
- `src/subscriptions/subscriptionConfig.ts` — entitlement/product constants, fallback plans, savings, trial, and platform API-key resolution.
- `src/subscriptions/subscriptionGateway.ts` — RevenueCat-independent types and gateway contract.
- `src/subscriptions/revenueCatSubscriptionGateway.ts` — RevenueCat SDK adapter and error/package mapping.
- `src/subscriptions/SubscriptionProvider.tsx` — identity-aware state machine and actions.
- `src/subscriptions/SubscriptionPaywallModal.tsx` — themed, RTL-safe, accessible modal card and inline legal content.
- `src/subscriptions/SubscriptionGate.tsx` — background blocking, Back blocking, and overlay composition.
- `src/subscriptions/index.ts` — public exports.
- `src/subscriptions/__tests__/subscriptionConfig.test.ts` — product/config math and key selection.
- `src/subscriptions/__tests__/revenueCatSubscriptionGateway.test.ts` — adapter behavior.
- `src/subscriptions/__tests__/SubscriptionProvider.test.tsx` — lifecycle, identity, and action state machine.
- `src/subscriptions/__tests__/SubscriptionPaywallModal.test.tsx` — approved UI behavior.
- `src/subscriptions/__tests__/SubscriptionGate.test.tsx` — all-app blocking behavior.
- `src/navigation/__tests__/RootNavigator.subscription.test.tsx` — routing/gate placement after onboarding.
- `__tests__/purchaseSafeLaunchModePlugin.test.ts` — persistent Android activity configuration.

### Modified files

- `package.json`, `package-lock.json` — RevenueCat and blur dependencies.
- `app.config.ts` — local plugin and public RevenueCat platform keys.
- `android/app/src/main/AndroidManifest.xml` — generated/current native `singleTop` result.
- `jest-setup.js` — deterministic native SDK mock.
- `App.tsx` — provider placement and suppression of walkthrough UI until entitlement is active.
- `src/navigation/RootNavigator.tsx` — wrap only the authenticated/onboarded `AppTabs` route in `SubscriptionGate`.
- `src/i18n/en.json`, `src/i18n/ru.json`, `src/i18n/he.json` — subscription copy, disclosures, errors, accessibility, and legal labels.
- `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\concepts\gofit-subscriptions.md` — Phase 1 result and Phase 2 continuation.
- `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\index.md` and `wiki\log.md` — durable memory updates.

## Task 1: Install RevenueCat and make native configuration prebuild-safe

**Files:**

- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `app.config.ts`
- Modify: `android/app/src/main/AndroidManifest.xml`
- Create: `plugins/withPurchaseSafeLaunchMode.js`
- Create: `__tests__/purchaseSafeLaunchModePlugin.test.ts`
- Modify: `__tests__/appConfig.test.ts`

- [ ] **Step 1: Extend the app-config test first**

Add assertions to the existing `__tests__/appConfig.test.ts` without removing its current GlitchTip/minSdk coverage:

```ts
it('exposes platform-specific RevenueCat public SDK keys', () => {
  const originalAppleKey = process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY;
  const originalGoogleKey = process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY;
  process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY = 'appl_test';
  process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY = 'goog_test';

  const config = createConfig({ config: { name: 'GoFit', slug: 'gofit' } } as ConfigContext);

  expect(config.extra).toMatchObject({
    revenueCatAppleApiKey: 'appl_test',
    revenueCatGoogleApiKey: 'goog_test',
  });
  expect(config.plugins).toContain('./plugins/withPurchaseSafeLaunchMode');

  process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY = originalAppleKey;
  process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY = originalGoogleKey;
});
```

- [ ] **Step 2: Write the failing config-plugin unit test**

Create `__tests__/purchaseSafeLaunchModePlugin.test.ts`:

```ts
const { setMainActivityLaunchMode } = require('../plugins/withPurchaseSafeLaunchMode');

describe('withPurchaseSafeLaunchMode', () => {
  it('sets the main Android activity to singleTop', () => {
    const manifest = {
      manifest: {
        application: [
          {
            activity: [
              {
                $: {
                  'android:name': '.MainActivity',
                  'android:launchMode': 'singleTask',
                },
                'intent-filter': [
                  {
                    action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                    category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    setMainActivityLaunchMode(manifest);

    expect(manifest.manifest.application[0].activity[0].$['android:launchMode']).toBe(
      'singleTop',
    );
  });
});
```

- [ ] **Step 3: Run the tests and verify RED**

Run:

```powershell
npx jest --runTestsByPath __tests__\appConfig.test.ts __tests__\purchaseSafeLaunchModePlugin.test.ts --runInBand
```

Expected: FAIL because RevenueCat extras/plugin and `withPurchaseSafeLaunchMode.js` do not exist.

- [ ] **Step 4: Install the compatible native packages**

Run:

```powershell
npm install react-native-purchases@10.4.2
npx expo install expo-blur
```

Expected: `package.json` and `package-lock.json` contain both dependencies, with no unrelated dependency removal.

- [ ] **Step 5: Implement the Expo config plugin**

Create `plugins/withPurchaseSafeLaunchMode.js`:

```js
const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

function setMainActivityLaunchMode(androidManifest) {
  const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(androidManifest);
  mainActivity.$['android:launchMode'] = 'singleTop';
  return androidManifest;
}

function withPurchaseSafeLaunchMode(config) {
  return withAndroidManifest(config, (configWithManifest) => {
    setMainActivityLaunchMode(configWithManifest.modResults);
    return configWithManifest;
  });
}

module.exports = withPurchaseSafeLaunchMode;
module.exports.setMainActivityLaunchMode = setMainActivityLaunchMode;
```

- [ ] **Step 6: Add public key mapping and the local plugin**

In `app.config.ts`, preserve all current GlitchTip and unrelated edits, add `'./plugins/withPurchaseSafeLaunchMode'` to `plugins`, and add:

```ts
revenueCatAppleApiKey: process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY,
revenueCatGoogleApiKey: process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY,
```

Change the checked-in current native manifest activity from:

```xml
android:launchMode="singleTask"
```

to:

```xml
android:launchMode="singleTop"
```

- [ ] **Step 7: Run config tests and verify GREEN**

Run the Step 3 command. Expected: PASS.

- [ ] **Step 8: Commit only Task 1 files**

```powershell
git add package.json package-lock.json app.config.ts android/app/src/main/AndroidManifest.xml plugins/withPurchaseSafeLaunchMode.js __tests__/appConfig.test.ts __tests__/purchaseSafeLaunchModePlugin.test.ts
git diff --cached --name-status
git commit -m "feat: configure RevenueCat native support"
```

Before committing, confirm staged files contain no `.env`, mobile Firebase config, signing material, or private store credentials.

## Task 2: Define the subscription domain and product configuration

**Files:**

- Create: `src/subscriptions/subscriptionConfig.ts`
- Create: `src/subscriptions/subscriptionGateway.ts`
- Create: `src/subscriptions/__tests__/subscriptionConfig.test.ts`

- [ ] **Step 1: Write failing product/config tests**

Create `src/subscriptions/__tests__/subscriptionConfig.test.ts`:

```ts
import { Platform } from 'react-native';
import {
  ANNUAL_SAVINGS_ILS,
  FALLBACK_PLANS,
  PREMIUM_ENTITLEMENT_ID,
  getRevenueCatApiKey,
  getRenewalDisclosureKey,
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
  });

  it('selects the public RevenueCat key for the runtime platform', () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    expect(getRevenueCatApiKey({ apple: 'appl_key', google: 'goog_key' })).toBe('goog_key');
    Object.defineProperty(Platform, 'OS', { value: 'ios' });
    expect(getRevenueCatApiKey({ apple: 'appl_key', google: 'goog_key' })).toBe('appl_key');
    Object.defineProperty(Platform, 'OS', { value: original });
  });

  it('maps each plan to a distinct auto-renewal disclosure', () => {
    expect(getRenewalDisclosureKey('annual')).toBe('subscription.renewalAnnual');
    expect(getRenewalDisclosureKey('monthly')).toBe('subscription.renewalMonthly');
  });
});
```

- [ ] **Step 2: Run the test and verify RED**

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\subscriptionConfig.test.ts --runInBand
```

Expected: FAIL because the subscription modules do not exist.

- [ ] **Step 3: Create the store-independent contract**

Create `src/subscriptions/subscriptionGateway.ts` with these exact public types:

```ts
export type SubscriptionPlanId = 'annual' | 'monthly';
export type SubscriptionAvailability = 'active' | 'inactive' | 'unavailable';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  productId: string;
  localizedPrice: string;
  priceIls: number;
  trialDays: number;
  availableForPurchase: boolean;
}

export interface SubscriptionSnapshot {
  availability: SubscriptionAvailability;
  plans: Record<SubscriptionPlanId, SubscriptionPlan>;
}

export type SubscriptionActionResult =
  | { status: 'active'; snapshot: SubscriptionSnapshot }
  | { status: 'inactive'; snapshot: SubscriptionSnapshot }
  | { status: 'cancelled' };

export interface SubscriptionGateway {
  identify(userId: string): Promise<void>;
  reset(): Promise<void>;
  getSnapshot(): Promise<SubscriptionSnapshot>;
  purchase(planId: SubscriptionPlanId): Promise<SubscriptionActionResult>;
  restore(): Promise<SubscriptionActionResult>;
  subscribe(listener: (snapshot: SubscriptionSnapshot) => void): () => void;
}
```

- [ ] **Step 4: Implement immutable approved configuration**

Create `src/subscriptions/subscriptionConfig.ts` with `PREMIUM_ENTITLEMENT_ID = 'premium'`, the two approved product IDs, numeric ILS prices, `trialDays: 3`, annual default selection, `ANNUAL_SAVINGS_ILS = 12 * 15 - 150`, `ANNUAL_MONTHLY_EQUIVALENT_ILS = 12.5`, and `getRevenueCatApiKey` selecting Apple/Google by `Platform.OS` while returning `undefined` for unsupported platforms or blank values.

Export `getRenewalDisclosureKey(planId)` exactly as exercised by the test. Freeze fallback objects with `Object.freeze` so UI code cannot mutate product configuration.

- [ ] **Step 5: Run the test and verify GREEN**

Run Step 2. Expected: PASS.

- [ ] **Step 6: Commit Task 2**

```powershell
git add src/subscriptions/subscriptionConfig.ts src/subscriptions/subscriptionGateway.ts src/subscriptions/__tests__/subscriptionConfig.test.ts
git commit -m "feat: define subscription domain"
```

## Task 3: Implement the RevenueCat gateway

**Files:**

- Create: `src/subscriptions/revenueCatSubscriptionGateway.ts`
- Create: `src/subscriptions/__tests__/revenueCatSubscriptionGateway.test.ts`
- Modify: `jest-setup.js`

- [ ] **Step 1: Add a deterministic RevenueCat Jest mock**

Extend `jest-setup.js` while preserving all existing mocks:

```js
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    logIn: jest.fn(),
    logOut: jest.fn(),
    getOfferings: jest.fn(),
    getCustomerInfo: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
  },
  PACKAGE_TYPE: { ANNUAL: 'ANNUAL', MONTHLY: 'MONTHLY' },
  PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: '1' },
}));
```

- [ ] **Step 2: Write failing adapter tests**

Create `src/subscriptions/__tests__/revenueCatSubscriptionGateway.test.ts` and construct SDK fixtures containing:

```ts
const annualPackage = {
  identifier: '$rc_annual',
  packageType: 'ANNUAL',
  product: { identifier: 'gofit_premium_annual', priceString: '₪150.00' },
};
const monthlyPackage = {
  identifier: '$rc_monthly',
  packageType: 'MONTHLY',
  product: { identifier: 'gofit_premium_monthly', priceString: '₪15.00' },
};
const activeCustomer = { entitlements: { active: { premium: { identifier: 'premium' } } } };
const inactiveCustomer = { entitlements: { active: {} } };
```

Cover these behaviors in separate tests:

```ts
it('returns unavailable without a platform SDK key');
it('configures once and identifies the Firebase UID');
it('maps annual and monthly offering packages by product ID');
it('marks premium customer info active');
it('does not purchase a missing package');
it('maps store-sheet cancellation to cancelled without throwing');
it('requires active premium after purchase');
it('restores and returns the refreshed entitlement');
it('removes the exact customer-info listener on unsubscribe');
```

Assertions must inspect returned domain snapshots/results, not only SDK mock call counts.

- [ ] **Step 3: Run adapter tests and verify RED**

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\revenueCatSubscriptionGateway.test.ts --runInBand
```

Expected: FAIL because the adapter does not exist.

- [ ] **Step 4: Implement the adapter**

Create a single exported `createRevenueCatSubscriptionGateway(options)` factory. Its options are:

```ts
interface RevenueCatGatewayOptions {
  apiKey?: string;
  purchases?: typeof Purchases;
}
```

The factory must:

- keep `configured`, `identifiedUserId`, and a private `Map<SubscriptionPlanId, PurchasesPackage>` inside the instance;
- call `Purchases.configure({ apiKey })` once only when a nonblank key exists;
- call `Purchases.logIn(userId)` when identity changes;
- clear identity/package cache on `reset()` and call `logOut()` only after configuration;
- fetch offerings and customer info together, selecting only packages whose product IDs equal the approved IDs;
- start `purchasePackage` only with the cached matching package;
- treat only `PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR` as cancellation;
- propagate other failures with safe domain errors that contain no receipt, token, or customer payload;
- determine active status only through `customerInfo.entitlements.active[PREMIUM_ENTITLEMENT_ID]`;
- use store `priceString` when present and fallback ILS display strings otherwise;
- attach/remove the same customer-info listener function and refresh offerings when listener customer info arrives.

- [ ] **Step 5: Run adapter tests and verify GREEN**

Run Step 3. Expected: PASS.

- [ ] **Step 6: Commit Task 3**

```powershell
git add jest-setup.js src/subscriptions/revenueCatSubscriptionGateway.ts src/subscriptions/__tests__/revenueCatSubscriptionGateway.test.ts
git commit -m "feat: add RevenueCat subscription gateway"
```

## Task 4: Build the identity-aware SubscriptionProvider

**Files:**

- Create: `src/subscriptions/SubscriptionProvider.tsx`
- Create: `src/subscriptions/__tests__/SubscriptionProvider.test.tsx`

- [ ] **Step 1: Write a provider harness and failing tests**

Create a test harness that exposes context state/actions as buttons/text. Use a fake gateway implementing the real contract, not a mocked provider. Cover separate tests for:

```ts
it('stays idle and does not initialize without an onboarded user ID');
it('identifies the user before loading subscription state');
it('shows active only when premium is active');
it('refreshes when the app returns to the foreground');
it('applies customer-info listener updates');
it('ignores a stale first user request after the UID changes');
it('uses one busy guard for purchase and restore');
it('keeps the gate after a cancelled purchase');
it('clears the gate after active purchase or restore');
it('reports unavailable and supports retry');
it('allows an in-memory bypass only when allowDevelopmentBypass is true');
it('resets the gateway when the user ID is cleared');
```

The desired public context is:

```ts
interface SubscriptionContextValue {
  status: 'idle' | 'checking' | 'active' | 'inactive' | 'unavailable';
  plans: Record<SubscriptionPlanId, SubscriptionPlan>;
  busyAction: 'purchase' | 'restore' | null;
  errorKey: string | null;
  developmentBypassActive: boolean;
  canUseDevelopmentBypass: boolean;
  purchase(planId: SubscriptionPlanId): Promise<void>;
  restore(): Promise<void>;
  retry(): Promise<void>;
  bypassForDevelopment(): void;
}
```

- [ ] **Step 2: Run provider tests and verify RED**

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\SubscriptionProvider.test.tsx --runInBand
```

Expected: FAIL because Provider/context do not exist.

- [ ] **Step 3: Implement the Provider state machine**

Implement `SubscriptionProvider` with injected `gateway` and `allowDevelopmentBypass = __DEV__` props. Use a monotonically increasing request ID plus current UID ref to reject stale async results. Subscribe only after successful identity, remove listeners on identity/unmount, and refresh only on AppState transition into `active`.

Use these stable error keys:

```ts
'subscription.errorUnavailable'
'subscription.errorPurchaseUnconfirmed'
'subscription.errorRestoreNotFound'
'subscription.errorGeneric'
```

Cancellation clears busy state and does not set an error. Development bypass changes context state in memory only; it must never call the gateway or persistence APIs.

- [ ] **Step 4: Run provider tests and verify GREEN**

Run Step 2. Expected: PASS with no act warnings.

- [ ] **Step 5: Commit Task 4**

```powershell
git add src/subscriptions/SubscriptionProvider.tsx src/subscriptions/__tests__/SubscriptionProvider.test.tsx
git commit -m "feat: manage subscription entitlement state"
```

## Task 5: Implement and localize the approved modal paywall

**Files:**

- Create: `src/subscriptions/SubscriptionPaywallModal.tsx`
- Create: `src/subscriptions/__tests__/SubscriptionPaywallModal.test.tsx`
- Modify: `src/i18n/en.json`
- Modify: `src/i18n/ru.json`
- Modify: `src/i18n/he.json`

- [ ] **Step 1: Write failing UI tests**

Render the real modal inside existing `ThemeProvider`/i18n test helpers. Cover:

```ts
it('selects annual and shows three-day trial plus yearly auto-renewal by default');
it('switches to monthly and updates the auto-renewal disclosure');
it('shows the annual saving and monthly equivalent');
it('disables purchase and shows unavailable copy without an offering');
it('shares the busy guard across purchase and restore controls');
it('shows an inline recoverable error and retry action');
it('opens terms and privacy inside the same overlay and returns to the paywall');
it('renders the development bypass only when allowed');
it('does not expose close, dismiss, or background actions');
```

Use accessibility queries for `button`, `radio`, `radiogroup`, `alert`, and modal heading roles/labels.

- [ ] **Step 2: Run modal tests and verify RED**

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\SubscriptionPaywallModal.test.tsx --runInBand
```

Expected: FAIL because the modal and translations do not exist.

- [ ] **Step 3: Add complete translation namespaces**

Add the same `subscription` key structure to English, Russian, and Hebrew:

```json
{
  "eyebrow": "GoFit Premium",
  "title": "3 days free. All of GoFit is yours.",
  "subtitle": "Nutrition, progress, goals, and health connections without limits.",
  "annual": "Annual",
  "monthly": "Monthly",
  "bestValue": "Best value",
  "annualEquivalent": "₪12.50/month · save ₪30",
  "trialCta": "Try 3 days free",
  "renewalAnnual": "Then ₪150 per year. Automatically renews every year until cancelled.",
  "renewalMonthly": "Then ₪15 per month. Automatically renews every month until cancelled.",
  "restore": "Restore purchases",
  "terms": "Terms",
  "privacy": "Privacy",
  "retry": "Try again",
  "busy": "Connecting to the store…",
  "unavailable": "Purchases are temporarily unavailable while store setup is completed.",
  "errorUnavailable": "The store is unavailable. Try again shortly.",
  "errorPurchaseUnconfirmed": "The purchase completed, but premium access could not be confirmed.",
  "errorRestoreNotFound": "No active subscription was found for this store account.",
  "errorGeneric": "Something went wrong. Please try again.",
  "developmentBypass": "Continue without a subscription (development only)",
  "legalBack": "Back to subscription",
  "modalAccessibilityLabel": "GoFit Premium subscription required"
}
```

Translate every value naturally into Russian and Hebrew; do not copy English fallback text into those files. Reuse the existing `terms.*` bodies for inline legal content, with Terms showing the general/nutrition/reminder sections and Privacy showing the privacy section.

- [ ] **Step 4: Implement the modal card**

Use an absolute overlay, `BlurView`, theme tokens, logical spacing helpers, `SafeAreaView`, and a scrollable centered card. The background layer has no press handler. The annual/monthly selectors use accessible radio semantics. Keep plan state local with initial value `annual`; call provider actions only from explicit controls.

Render legal content as an internal card mode (`'terms' | 'privacy' | null`) so users can read it without navigating behind the blocking overlay. Use `accessibilityViewIsModal`, announce errors as alerts, honor font scaling, and keep content reachable on short screens.

- [ ] **Step 5: Run modal tests and verify GREEN**

Run Step 2. Expected: PASS.

- [ ] **Step 6: Commit Task 5**

```powershell
git add src/subscriptions/SubscriptionPaywallModal.tsx src/subscriptions/__tests__/SubscriptionPaywallModal.test.tsx src/i18n/en.json src/i18n/ru.json src/i18n/he.json
git commit -m "feat: add mandatory subscription paywall"
```

## Task 6: Gate the application after onboarding

**Files:**

- Create: `src/subscriptions/SubscriptionGate.tsx`
- Create: `src/subscriptions/index.ts`
- Create: `src/subscriptions/__tests__/SubscriptionGate.test.tsx`
- Modify: `App.tsx`
- Modify: `src/navigation/RootNavigator.tsx`
- Create: `src/navigation/__tests__/RootNavigator.subscription.test.tsx`

- [ ] **Step 1: Write failing gate tests**

Cover these real behaviors:

```ts
it('renders children without an overlay for active premium');
it('keeps children mounted behind the overlay for inactive premium');
it('blocks child pointer and accessibility interaction while gated');
it('shows checking state without briefly granting interaction');
it('does not gate when Provider status is idle before onboarding');
it('consumes Android Back while the paywall is visible');
it('removes the overlay after development bypass');
```

Mock only the context value and native `BackHandler`; render the real `SubscriptionGate` and `SubscriptionPaywallModal`.

- [ ] **Step 2: Write the RootNavigator subscription placement test**

Create a focused navigator test with mocked Auth/Onboarding/AppTabs components and auth-store states. Assert:

```ts
it('does not mount the subscription gate for signed-out users');
it('does not mount the subscription gate during onboarding');
it('mounts AppTabs through the subscription gate for completed profiles');
```

- [ ] **Step 3: Run gate/navigation tests and verify RED**

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\SubscriptionGate.test.tsx src\navigation\__tests__\RootNavigator.subscription.test.tsx --runInBand
```

Expected: FAIL because the gate and route integration do not exist.

- [ ] **Step 4: Implement the gate**

`SubscriptionGate` must always keep children mounted. When status is `checking`, `inactive`, or `unavailable`, wrap the background with `pointerEvents="none"` and `importantForAccessibility="no-hide-descendants"`, render the overlay above it, and register a `BackHandler` callback returning `true`. Active, idle, or development-bypassed state restores normal interaction.

- [ ] **Step 5: Integrate Provider and gate without breaking Auth/Onboarding**

In `App.tsx`, create the gateway once with `React.useMemo`, using `Constants.expoConfig?.extra` platform keys and `getRevenueCatApiKey`. Wrap `RootNavigator` in `SubscriptionProvider`, passing a user ID only when `user && profile?.onboardingComplete`. Keep GlitchTip, notification diagnostics, Health Connect, theme, error boundary, and existing dirty-tree work unchanged.

In `RootNavigator.tsx`, replace only the completed-profile App route component with a small stable component that renders:

```tsx
<SubscriptionGate>
  <AppTabs />
</SubscriptionGate>
```

Ensure `ProductWalkthroughOverlay` renders only when subscription context is `active`, `idle`, or development-bypassed so it cannot appear above a mandatory paywall.

- [ ] **Step 6: Export the bounded public API**

Create `src/subscriptions/index.ts` exporting Provider, context hook, gate, config helpers, and the gateway factory. Do not export RevenueCat SDK types to consumers.

- [ ] **Step 7: Run gate/navigation tests and verify GREEN**

Run Step 3. Expected: PASS.

- [ ] **Step 8: Run the existing app integration test**

```powershell
npx jest --runTestsByPath __tests__\App.integration.test.tsx --runInBand
```

Expected: PASS after extending its setup with an active fake gateway so unrelated app scenarios do not stall behind the new paywall.

- [ ] **Step 9: Commit Task 6**

```powershell
git add App.tsx src/navigation/RootNavigator.tsx src/navigation/__tests__/RootNavigator.subscription.test.tsx src/subscriptions/SubscriptionGate.tsx src/subscriptions/index.ts src/subscriptions/__tests__/SubscriptionGate.test.tsx __tests__/App.integration.test.tsx
git commit -m "feat: gate GoFit behind premium access"
```

## Task 7: Verify Phase 1 and update durable memory

**Files:**

- Verify: all Phase 1 source and test files listed above
- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\concepts\gofit-subscriptions.md`
- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\index.md`
- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\log.md`

- [ ] **Step 1: Run all targeted subscription tests together**

```powershell
npx jest --runTestsByPath __tests__\appConfig.test.ts __tests__\purchaseSafeLaunchModePlugin.test.ts src\subscriptions\__tests__\subscriptionConfig.test.ts src\subscriptions\__tests__\revenueCatSubscriptionGateway.test.ts src\subscriptions\__tests__\SubscriptionProvider.test.tsx src\subscriptions\__tests__\SubscriptionPaywallModal.test.tsx src\subscriptions\__tests__\SubscriptionGate.test.tsx src\navigation\__tests__\RootNavigator.subscription.test.tsx __tests__\App.integration.test.tsx --runInBand
```

Expected: all suites PASS with no unhandled promise rejection or React act warning.

- [ ] **Step 2: Run TypeScript verification**

```powershell
npx tsc --noEmit
```

Expected: exit code 0.

- [ ] **Step 3: Verify generated Expo configuration**

```powershell
npx expo config --type prebuild | Select-String -Pattern 'withPurchaseSafeLaunchMode|revenueCatAppleApiKey|revenueCatGoogleApiKey|minSdkVersion'
```

Expected: local plugin and minSdk 26 are present; unset public keys are not printed with secret values.

- [ ] **Step 4: Compile the native Android integration**

```powershell
$env:JAVA_HOME='C:\Program Files\Android\openjdk\jdk-21.0.8'
$env:Path="$env:JAVA_HOME\bin;$env:Path"
.\gradlew.bat --no-daemon :app:compileDebugKotlin
```

Expected: `BUILD SUCCESSFUL`, proving RevenueCat and blur native dependencies compile with the current app.

- [ ] **Step 5: Inspect the Android manifest result**

```powershell
Select-String -Path android\app\src\main\AndroidManifest.xml -Pattern 'com.android.vending.BILLING|android:launchMode="singleTop"'
```

Expected: purchase permission is contributed after native dependency integration/prebuild and MainActivity uses `singleTop`. If the checked-in manifest does not include the merged library permission, inspect the merged debug manifest under `android/app/build/intermediates/merged_manifests` instead; do not manually duplicate a permission already contributed by RevenueCat.

- [ ] **Step 6: Run a manual development-build smoke test**

Confirm on Android:

1. Auth and onboarding remain usable.
2. Dashboard mounts behind the centered, non-dismissible modal.
3. Background, Back, and walkthrough controls cannot bypass the modal.
4. Annual is initially selected; monthly changes the disclosure.
5. Terms/Privacy open inside the overlay.
6. With no public key/offering, purchase reports unavailable without crashing.
7. Development bypass grants access only until process restart.
8. A release-mode build contains no bypass button.

- [ ] **Step 7: Update Obsidian with actual results and the exact Phase 2 start**

Change `gofit-subscriptions.md` status from `planned-phase-1` to either `phase-1-complete` or an accurate partial status. Record files actually created, commands and outcomes, unresolved failures, and these next external steps: create Apple/Google products, create three-day offers, configure RevenueCat entitlement/offering/packages/keys, connect authenticated Firebase webhook processing, enforce server entitlement, and run sandbox lifecycle tests. Update `wiki/index.md` date/description and append a dated `wiki/log.md` entry. Never record secret values.

- [ ] **Step 8: Run final staged safety checks**

```powershell
git status --short
git diff --check
git ls-files | Select-String -Pattern '\.env|google-services\.json|GoogleService-Info\.plist|\.jks|\.keystore|sentry\.properties|local\.properties|\.apk|\.aab|android/app/release/'
```

Confirm no subscription work stages secrets, local state, screenshots, APKs, build output, or caches.

- [ ] **Step 9: Record the final implementation state**

Run `git status --short` once more and report every remaining modified/untracked file. Subscription files should already be committed by Tasks 1–6. Leave unrelated pre-existing GlitchTip, daily-menu, Firebase, and local artifact changes untouched and unstaged.
