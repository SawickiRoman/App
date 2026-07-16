# Temporary Subscription Test Bypass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a dedicated closed-testing Android App Bundle that gives all test-track recipients full GoFit access while production keeps the existing mandatory RevenueCat paywall.

**Architecture:** Expo build configuration embeds one fail-closed boolean, `subscriptionGateEnabled`. `App.tsx` reads it once and passes it explicitly to the navigation subscription boundary and the product-walkthrough visibility gate; EAS uses separate store profiles for closed testing and production.

**Tech Stack:** Expo 54, React Native 0.81, TypeScript, EAS Build, RevenueCat, Jest, React Native Testing Library.

---

## File Map

- Modify `app.config.ts`: strictly convert the EAS environment value into the embedded boolean.
- Modify `eas.json`: add a closed-testing store profile and make production explicitly enable subscription gating.
- Modify `package.json`: add a named closed-testing build command.
- Create `__tests__/easConfig.test.ts`: lock down the test and production EAS profiles.
- Modify `__tests__/appConfig.test.ts`: verify the fail-closed Expo value conversion.
- Modify `src/subscriptions/subscriptionConfig.ts`: resolve the embedded runtime value with a safe enabled default.
- Modify `src/subscriptions/index.ts`: export the runtime resolver.
- Modify `App.tsx`: read the flag once and pass it to all access-related UI boundaries.
- Modify `src/navigation/RootNavigator.tsx`: pass the explicit value into `SubscriptionGate`.
- Modify `src/subscriptions/SubscriptionGate.tsx`: skip blocking, modal rendering, and Back interception when disabled.
- Modify `src/subscriptions/__tests__/subscriptionConfig.test.ts`: test strict runtime resolution.
- Modify `src/subscriptions/__tests__/SubscriptionGate.test.tsx`: test inactive and unavailable states with the gate disabled.
- Modify `src/navigation/__tests__/RootNavigator.subscription.test.tsx`: verify navigation forwards the flag.
- Modify `__tests__/App.integration.test.tsx`: verify the embedded value reaches both access-related UI boundaries.
- Update `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\concepts\gofit-subscriptions.md`, `wiki\index.md`, and `wiki\log.md`: record the implemented state and exact production restoration procedure.

### Task 1: Lock Down Build Profiles And Embedded Configuration

**Files:**

- Modify: `app.config.ts`
- Modify: `eas.json`
- Modify: `package.json`
- Test: `__tests__/appConfig.test.ts`
- Create: `__tests__/easConfig.test.ts`

- [ ] **Step 1: Write failing Expo configuration tests**

Add tests that preserve and restore `SUBSCRIPTION_GATE_ENABLED`, then assert only the exact string `false` disables the embedded boolean:

```ts
it('disables subscription gating only for the explicit closed-testing value', () => {
  const original = process.env.SUBSCRIPTION_GATE_ENABLED;

  try {
    process.env.SUBSCRIPTION_GATE_ENABLED = 'false';
    expect(
      createConfig({ config: { name: 'GoFit', slug: 'gofit' } } as ConfigContext).extra,
    ).toMatchObject({ subscriptionGateEnabled: false });

    process.env.SUBSCRIPTION_GATE_ENABLED = 'FALSE';
    expect(
      createConfig({ config: { name: 'GoFit', slug: 'gofit' } } as ConfigContext).extra,
    ).toMatchObject({ subscriptionGateEnabled: true });

    delete process.env.SUBSCRIPTION_GATE_ENABLED;
    expect(
      createConfig({ config: { name: 'GoFit', slug: 'gofit' } } as ConfigContext).extra,
    ).toMatchObject({ subscriptionGateEnabled: true });
  } finally {
    if (original === undefined) delete process.env.SUBSCRIPTION_GATE_ENABLED;
    else process.env.SUBSCRIPTION_GATE_ENABLED = original;
  }
});
```

- [ ] **Step 2: Write the failing EAS profile test**

Create `__tests__/easConfig.test.ts`:

```ts
import easConfig from '../eas.json';

describe('EAS subscription access profiles', () => {
  it('builds closed testing for the store with the paywall disabled', () => {
    expect(easConfig.build['closed-testing']).toMatchObject({
      distribution: 'store',
      env: { SUBSCRIPTION_GATE_ENABLED: 'false' },
      android: { buildType: 'app-bundle' },
    });
  });

  it('fails closed by explicitly enabling the production paywall', () => {
    expect(easConfig.build.production).toMatchObject({
      distribution: 'store',
      env: { SUBSCRIPTION_GATE_ENABLED: 'true' },
      android: { buildType: 'app-bundle' },
    });
  });
});
```

- [ ] **Step 3: Run the configuration tests and verify RED**

Run:

```powershell
npx jest --runTestsByPath __tests__\appConfig.test.ts __tests__\easConfig.test.ts --runInBand
```

Expected: FAIL because `subscriptionGateEnabled` and the `closed-testing` profile do not exist.

- [ ] **Step 4: Embed the strict boolean in Expo configuration**

Add this helper above the exported config factory in `app.config.ts`:

```ts
export function resolveSubscriptionGateBuildValue(value?: string): boolean {
  return value !== 'false';
}
```

Add this property under `extra`:

```ts
subscriptionGateEnabled: resolveSubscriptionGateBuildValue(
  process.env.SUBSCRIPTION_GATE_ENABLED,
),
```

- [ ] **Step 5: Add explicit test and production store profiles**

Add the closed-testing profile to `eas.json` and add the explicit production environment value:

```json
"closed-testing": {
  "environment": "preview",
  "distribution": "store",
  "env": {
    "SUBSCRIPTION_GATE_ENABLED": "false"
  },
  "android": {
    "buildType": "app-bundle"
  }
},
"production": {
  "environment": "production",
  "distribution": "store",
  "env": {
    "SUBSCRIPTION_GATE_ENABLED": "true"
  },
  "android": {
    "buildType": "app-bundle"
  }
}
```

Add this script to `package.json`:

```json
"build:closed-testing": "eas build -p android --profile closed-testing"
```

- [ ] **Step 6: Run the configuration tests and verify GREEN**

Run:

```powershell
npx jest --runTestsByPath __tests__\appConfig.test.ts __tests__\easConfig.test.ts --runInBand
```

Expected: PASS, 2 suites.

- [ ] **Step 7: Commit the build configuration boundary**

```powershell
git add app.config.ts eas.json package.json __tests__\appConfig.test.ts __tests__\easConfig.test.ts
git commit -m "build: separate subscription test and production profiles"
```

### Task 2: Resolve Runtime Configuration Safely

**Files:**

- Modify: `src/subscriptions/subscriptionConfig.ts`
- Modify: `src/subscriptions/index.ts`
- Test: `src/subscriptions/__tests__/subscriptionConfig.test.ts`

- [ ] **Step 1: Write the failing runtime-resolution test**

Import `isSubscriptionGateEnabled` and add:

```ts
it('disables the runtime gate only for an embedded boolean false', () => {
  expect(isSubscriptionGateEnabled({ subscriptionGateEnabled: false })).toBe(false);
  expect(isSubscriptionGateEnabled({ subscriptionGateEnabled: true })).toBe(true);
  expect(isSubscriptionGateEnabled({ subscriptionGateEnabled: 'false' })).toBe(true);
  expect(isSubscriptionGateEnabled({})).toBe(true);
  expect(isSubscriptionGateEnabled(undefined)).toBe(true);
});
```

- [ ] **Step 2: Run the targeted test and verify RED**

Run:

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\subscriptionConfig.test.ts --runInBand
```

Expected: FAIL because `isSubscriptionGateEnabled` is not exported.

- [ ] **Step 3: Implement the fail-closed runtime resolver**

Add to `src/subscriptions/subscriptionConfig.ts`:

```ts
export interface SubscriptionRuntimeExtra {
  subscriptionGateEnabled?: unknown;
}

export function isSubscriptionGateEnabled(extra?: SubscriptionRuntimeExtra | null): boolean {
  return extra?.subscriptionGateEnabled !== false;
}
```

Export `isSubscriptionGateEnabled` and `SubscriptionRuntimeExtra` from `src/subscriptions/index.ts`.

- [ ] **Step 4: Run the targeted test and verify GREEN**

Run:

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\subscriptionConfig.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 5: Commit the runtime resolver**

```powershell
git add src\subscriptions\subscriptionConfig.ts src\subscriptions\index.ts src\subscriptions\__tests__\subscriptionConfig.test.ts
git commit -m "feat: resolve subscription gate configuration safely"
```

### Task 3: Bypass The Paywall Without Changing Subscription State

**Files:**

- Modify: `src/subscriptions/SubscriptionGate.tsx`
- Test: `src/subscriptions/__tests__/SubscriptionGate.test.tsx`

- [ ] **Step 1: Make the gate test helper accept explicit enablement**

Change the helper signature and render call:

```tsx
function renderGate(enabled = true) {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 24, right: 0, bottom: 24, left: 0 },
      }}
    >
      <ThemeProvider>
        <SubscriptionGate enabled={enabled}>
          <TouchableOpacity accessibilityRole="button" testID="child-action">
            <Text>Child action</Text>
          </TouchableOpacity>
        </SubscriptionGate>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}
```

- [ ] **Step 2: Write failing disabled-gate behavior tests**

Add:

```tsx
it.each(['inactive', 'unavailable'] as const)(
  'keeps full interaction for %s RevenueCat state when the gate is disabled',
  (status) => {
    mockSubscription = createSubscription({ status });
    const screen = renderGate(false);

    expect(screen.queryByLabelText('GoFit Premium subscription required')).toBeNull();
    expect(screen.getByTestId('subscription-gate-content').props.pointerEvents).toBe('auto');
    expect(screen.getByTestId('subscription-gate-content').props.importantForAccessibility).toBe(
      'auto',
    );
    expect(BackHandler.addEventListener).not.toHaveBeenCalled();
  },
);
```

- [ ] **Step 3: Run the gate test and verify RED**

Run:

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\SubscriptionGate.test.tsx --runInBand
```

Expected: FAIL because `SubscriptionGate` has no `enabled` prop and still renders the modal.

- [ ] **Step 4: Implement the presentation-only bypass**

Change `SubscriptionGate` to:

```tsx
interface SubscriptionGateProps {
  children: React.ReactNode;
  enabled?: boolean;
}

export function SubscriptionGate({ children, enabled = true }: SubscriptionGateProps) {
  const subscription = useSubscription();
  const blocked =
    enabled &&
    !subscription.developmentBypassActive &&
    (subscription.status === 'checking' ||
      subscription.status === 'inactive' ||
      subscription.status === 'unavailable');

  React.useEffect(() => {
    if (!blocked) {
      return undefined;
    }

    const backSubscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => backSubscription.remove();
  }, [blocked]);

  return (
    <View style={styles.container}>
      <View
        importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
        pointerEvents={blocked ? 'none' : 'auto'}
        style={styles.container}
        testID="subscription-gate-content"
      >
        {children}
      </View>
      {blocked ? <SubscriptionPaywallModal /> : null}
    </View>
  );
}
```

The implementation must not call `bypassForDevelopment`, set `status` to active, write storage, or create an entitlement.

- [ ] **Step 5: Run the gate test and verify GREEN**

Run:

```powershell
npx jest --runTestsByPath src\subscriptions\__tests__\SubscriptionGate.test.tsx --runInBand
```

Expected: PASS, including all existing mandatory-paywall tests.

- [ ] **Step 6: Commit the gate behavior**

```powershell
git add src\subscriptions\SubscriptionGate.tsx src\subscriptions\__tests__\SubscriptionGate.test.tsx
git commit -m "feat: bypass subscription presentation for test builds"
```

### Task 4: Wire One Flag Through App, Navigation, And Walkthrough

**Files:**

- Modify: `App.tsx`
- Modify: `src/navigation/RootNavigator.tsx`
- Test: `src/navigation/__tests__/RootNavigator.subscription.test.tsx`
- Test: `__tests__/App.integration.test.tsx`

- [ ] **Step 1: Make the navigation subscription mock expose the received value**

In `RootNavigator.subscription.test.tsx`, capture the prop:

```tsx
let receivedSubscriptionGateEnabled: boolean | undefined;

jest.mock('../../subscriptions', () => ({
  SubscriptionGate: ({ children, enabled }: { children: React.ReactNode; enabled?: boolean }) => {
    receivedSubscriptionGateEnabled = enabled;
    return <MockView testID="subscription-gate">{children}</MockView>;
  },
}));
```

Reset the captured value in `beforeEach`, allow `renderNavigator(subscriptionGateEnabled = true)`, and add:

```tsx
it('forwards disabled subscription gating to the application boundary', async () => {
  const user = createUser();
  const profile = createProfile(true);
  mockAuthChangeUser = user;
  mockAccountProfile = profile;
  useAuthStore.setState({ user, profile, isHydrating: false });

  renderNavigator(false);

  await waitFor(() => expect(receivedSubscriptionGateEnabled).toBe(false));
});
```

- [ ] **Step 2: Make the app integration subscription mock expose both boundaries**

Replace the static Expo extra mock with mutable test state near the top of `App.integration.test.tsx`:

```tsx
const mockExpoExtra: { subscriptionGateEnabled?: unknown } = {};
let mockSubscriptionStatus: 'active' | 'unavailable' = 'active';

jest.mock('expo-constants', () => ({
  expoConfig: {
    get extra() {
      return mockExpoExtra;
    },
  },
}));
```

Mock the walkthrough presentation so its gate is observable:

```tsx
jest.mock('../src/features/productWalkthrough/ProductWalkthroughOverlay', () => ({
  ProductWalkthroughOverlay: () => <MockView testID="product-walkthrough-overlay" />,
}));
```

Replace the existing subscription mock's relevant members with:

```tsx
SubscriptionGate: ({ children, enabled }: { children: unknown; enabled?: boolean }) => (
  <MockView testID={`subscription-gate-${enabled ? 'enabled' : 'disabled'}`}>
    {children}
  </MockView>
),
useSubscription: () => ({
  status: mockSubscriptionStatus,
  plans: mockSubscriptionPlans,
  busyAction: null,
  errorKey: null,
  developmentBypassActive: false,
  canUseDevelopmentBypass: false,
  purchase: jest.fn(async () => undefined),
  restore: jest.fn(async () => undefined),
  retry: jest.fn(async () => undefined),
  bypassForDevelopment: jest.fn(),
}),
isSubscriptionGateEnabled: (extra?: { subscriptionGateEnabled?: unknown }) =>
  extra?.subscriptionGateEnabled !== false,
```

In `beforeEach`, reset both values:

```ts
delete mockExpoExtra.subscriptionGateEnabled;
mockSubscriptionStatus = 'active';
```

Add an integration test that configures an authenticated onboarded user, assigns `mockExpoExtra.subscriptionGateEnabled = false`, assigns `mockSubscriptionStatus = 'unavailable'`, renders the app, and asserts:

```tsx
expect(await screen.findByTestId('subscription-gate-disabled')).toBeTruthy();
expect(screen.getByTestId('product-walkthrough-overlay')).toBeTruthy();
```

Restore the mocked Expo extra in `beforeEach` so other integration tests retain the default enabled behavior.

- [ ] **Step 3: Run navigation and integration tests and verify RED**

Run:

```powershell
npx jest --runTestsByPath src\navigation\__tests__\RootNavigator.subscription.test.tsx __tests__\App.integration.test.tsx --runInBand
```

Expected: FAIL because `App` and `RootNavigator` do not pass the embedded flag.

- [ ] **Step 4: Read the embedded flag once in App**

Extend `RevenueCatExtraConfig`:

```ts
subscriptionGateEnabled?: unknown;
```

Import `isSubscriptionGateEnabled`, resolve it once in `AppContent`, and use it for both boundaries:

```tsx
const revenueCatExtra = React.useMemo(() => getRevenueCatExtraConfig(), []);
const subscriptionGateEnabled = isSubscriptionGateEnabled(revenueCatExtra);

const subscriptionGateway = React.useMemo(
  () =>
    createRevenueCatSubscriptionGateway({
      apiKey: getRevenueCatApiKey({
        apple: revenueCatExtra.revenueCatAppleApiKey,
        google: revenueCatExtra.revenueCatGoogleApiKey,
      }),
    }),
  [revenueCatExtra.revenueCatAppleApiKey, revenueCatExtra.revenueCatGoogleApiKey],
);
```

Pass `subscriptionGateEnabled` into `RootNavigator` and `ProductWalkthroughOverlayGate`. Update walkthrough visibility:

```tsx
const canShowWalkthrough =
  !subscriptionGateEnabled ||
  subscription.developmentBypassActive ||
  subscription.status === 'active' ||
  subscription.status === 'idle';
```

- [ ] **Step 5: Forward the value through navigation**

Add focused props:

```tsx
interface RootNavigatorProps {
  subscriptionGateEnabled?: boolean;
}

function GatedAppTabs({ subscriptionGateEnabled }: { subscriptionGateEnabled: boolean }) {
  return (
    <SubscriptionGate enabled={subscriptionGateEnabled}>
      <AppTabs />
    </SubscriptionGate>
  );
}

export function RootNavigator({ subscriptionGateEnabled = true }: RootNavigatorProps) {
```

Replace only the existing function declaration line with the declaration above, leaving its current body intact. The other body change is the `App` stack rendering shown below; do not change auth, notification, onboarding, or weight-prompt behavior.

Render the `App` stack through a child function that supplies the explicit value:

```tsx
<Stack.Screen name="App">
  {() => <GatedAppTabs subscriptionGateEnabled={subscriptionGateEnabled} />}
</Stack.Screen>
```

- [ ] **Step 6: Run navigation and integration tests and verify GREEN**

Run:

```powershell
npx jest --runTestsByPath src\navigation\__tests__\RootNavigator.subscription.test.tsx __tests__\App.integration.test.tsx --runInBand
```

Expected: PASS.

- [ ] **Step 7: Commit application wiring**

```powershell
git add App.tsx src\navigation\RootNavigator.tsx src\navigation\__tests__\RootNavigator.subscription.test.tsx __tests__\App.integration.test.tsx
git commit -m "feat: wire test subscription access through app"
```

### Task 5: Verify Evaluated Configurations And Update Durable Memory

**Files:**

- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\concepts\gofit-subscriptions.md`
- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\index.md`
- Modify: `D:\Programs\Obsidian\Vaults\GoFit vault\wiki\log.md`

- [ ] **Step 1: Run the complete targeted regression set**

```powershell
npx jest --runTestsByPath __tests__\appConfig.test.ts __tests__\easConfig.test.ts src\subscriptions\__tests__\subscriptionConfig.test.ts src\subscriptions\__tests__\SubscriptionProvider.test.tsx src\subscriptions\__tests__\SubscriptionPaywallModal.test.tsx src\subscriptions\__tests__\SubscriptionGate.test.tsx src\navigation\__tests__\RootNavigator.subscription.test.tsx __tests__\App.integration.test.tsx --runInBand
```

Expected: all suites PASS with no unexpected warnings.

- [ ] **Step 2: Run TypeScript verification**

```powershell
npx tsc --noEmit
```

Expected: exit code 0.

- [ ] **Step 3: Inspect evaluated closed-testing configuration**

```powershell
$env:SUBSCRIPTION_GATE_ENABLED='false'
npx expo config --type public
Remove-Item Env:SUBSCRIPTION_GATE_ENABLED
```

Expected: `extra.subscriptionGateEnabled` is `false`; RevenueCat source code and Android billing permission remain present.

- [ ] **Step 4: Inspect evaluated production configuration**

```powershell
$env:SUBSCRIPTION_GATE_ENABLED='true'
npx expo config --type public
Remove-Item Env:SUBSCRIPTION_GATE_ENABLED
```

Expected: `extra.subscriptionGateEnabled` is `true`.

- [ ] **Step 5: Update Obsidian from planned to implemented**

In `gofit-subscriptions.md`:

- change the temporary bypass heading from “Approved, Not Yet Implemented” to “Implemented”;
- record the exact files and passing verification commands;
- retain the production re-enablement checklist;
- state that `npm run build:closed-testing` is only for Google Play closed testing;
- state that production must use `npm run build:production` after increasing Android version code;
- keep the warning never to promote the bypass-enabled AAB.

Set `wiki/index.md`'s `updated` date to `2026-07-16` and append a dated implementation entry to `wiki/log.md`. Do not copy EAS credentials, Firebase configuration, RevenueCat keys, service account JSON, or generated AAB files into the wiki.

- [ ] **Step 6: Review repository state and sensitive artifacts**

```powershell
git status --short
git diff --check
git ls-files | Select-String -Pattern '\.env|google-services\.json|GoogleService-Info\.plist|\.jks|\.keystore|sentry\.properties|local\.properties|\.apk|\.aab|android/app/release/'
```

Expected: only intended source/test/config files are changed; no sensitive or generated artifact is staged.

- [ ] **Step 7: Commit any remaining repository documentation changes**

If repository-tracked documentation changed during verification:

```powershell
git add docs\superpowers\plans\2026-07-16-temporary-subscription-test-bypass.md
git commit -m "docs: record subscription test bypass implementation"
```

Do not stage the external Obsidian vault from the GoFit repository.

## Production Re-Enablement Checklist After Testing

1. Leave the test bypass implementation intact for future closed-testing builds.
2. Increase `android.versionCode` or the native Gradle version code before creating the production artifact.
3. Confirm the `production` EAS profile contains `SUBSCRIPTION_GATE_ENABLED: "true"`.
4. Run the targeted subscription tests and `npx tsc --noEmit`.
5. Evaluate Expo configuration with the production value and confirm `subscriptionGateEnabled: true`.
6. Run `npm run build:production` and upload that new AAB.
7. Never promote an AAB created by `npm run build:closed-testing` to production.
8. Complete the existing RevenueCat/Google Play Phase 2 setup and sandbox lifecycle checks before enabling the mandatory public paywall.
