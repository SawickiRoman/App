# Temporary Subscription Test Bypass Design

## Goal

Let closed-test participants use the complete GoFit application without encountering the subscription paywall, while preserving the existing RevenueCat subscription implementation and making re-enablement for production an explicit, verifiable build step.

## Scope

- Keep the current RevenueCat gateway, provider, products, entitlement, purchase flow, restore flow, and mandatory paywall behavior unchanged.
- Do not add the previously discussed dismissible three-day application access period.
- Disable subscription gating only in a dedicated Google Play closed-testing build.
- Re-enable the existing mandatory paywall in a new production build after the testing period.

## Considered Approaches

### Dedicated build-time flag — selected

A non-secret Expo configuration value is set by the EAS build profile. The closed-testing profile sets the subscription gate to disabled, while production sets it to enabled. The flag is embedded in the application artifact, so behavior is deterministic and does not depend on network availability.

### Remote configuration switch — rejected

A server-side switch would avoid rebuilding the application, but a mistaken or compromised remote value could unlock production for every user. It would also make startup behavior depend on configuration fetch and cache semantics.

### Manual code edit — rejected

Commenting out the gate before testing and restoring it later is simple but error-prone, difficult to audit, and easy to forget during release preparation.

## Architecture

`app.config.ts` exposes a boolean `subscriptionGateEnabled` value under Expo `extra`. Its safe default is enabled: only the exact build environment value used by the dedicated closed-testing profile may disable it.

`eas.json` defines separate store-build profiles:

- `closed-testing`: creates an Android App Bundle with subscription gating disabled for upload to the Google Play closed-testing track.
- `production`: creates an Android App Bundle with subscription gating explicitly enabled.

The subscription UI boundary reads the embedded boolean. When disabled, `SubscriptionGate` renders its children with normal pointer and accessibility interaction and never mounts `SubscriptionPaywallModal`. RevenueCat integration remains compiled and available; the bypass does not create, modify, or imitate a purchase or entitlement.

The production build configuration is covered by automated tests so a missing or malformed value fails closed by enabling the gate. Restoring subscriptions requires a new production bundle with a higher Google Play version code; the already-installed testing artifact does not change remotely.

## Tester Identification

GoFit does not attempt to read Google account identities or tester membership. Google Play Console remains responsible for selecting closed-test recipients by email list or Google Group. Every authorized recipient who installs the closed-testing artifact receives the same ungated application behavior.

This is artifact-level test access, not a user-level premium entitlement. It must not be used as the future server-authoritative entitlement mechanism.

## Data Flow

1. EAS evaluates the selected build profile.
2. The profile supplies the subscription-gate environment value to `app.config.ts`.
3. Expo embeds the parsed boolean in the application configuration.
4. `SubscriptionGate` reads the value at runtime.
5. The closed-testing artifact renders GoFit directly; the production artifact applies the existing RevenueCat status gate.

No Firestore document, Firebase custom claim, RevenueCat customer record, purchase receipt, or local persistent bypass is written.

## Failure Safety

- Missing, empty, or unrecognized configuration enables the subscription gate.
- Only an exact explicit test value disables the gate.
- Production configuration explicitly enables the gate and has an automated assertion.
- The bypass is not remotely mutable after the artifact is built.
- Re-enablement requires building and publishing a new artifact, which makes the monetization change visible in source control and release review.

## Testing

Automated tests cover:

- strict parsing and safe-enabled default in Expo configuration;
- closed-testing configuration disabling the gate;
- production configuration enabling the gate;
- `SubscriptionGate` rendering active children without a paywall when the feature is disabled, regardless of inactive or unavailable RevenueCat state;
- existing mandatory-paywall behavior remaining unchanged when the feature is enabled;
- application integration passing the embedded configuration into the gate boundary.

Acceptance checks:

```powershell
npx jest --runTestsByPath __tests__\appConfig.test.ts src\subscriptions\__tests__\SubscriptionGate.test.tsx __tests__\App.integration.test.tsx --runInBand
npx tsc --noEmit
npx expo config --type public
```

Before the production release, generate and inspect production configuration and confirm `subscriptionGateEnabled: true`, then build a new store AAB with an incremented Android version code.

## Post-Testing Re-Enablement

After the closed-testing requirement is complete:

1. Keep the bypass code and closed-testing profile for future QA; do not delete RevenueCat code or repurpose the profile for production.
2. Ensure the production profile supplies the enabled value.
3. Increase the Android version code for the production artifact.
4. Inspect the evaluated Expo production configuration and verify the gate is enabled.
5. Run the targeted subscription tests and TypeScript verification.
6. Build and upload the new production AAB rather than promoting the bypass-enabled testing artifact.
7. Complete the existing Phase 2 RevenueCat/Google Play configuration and sandbox lifecycle checks before making the mandatory paywall publicly available.
