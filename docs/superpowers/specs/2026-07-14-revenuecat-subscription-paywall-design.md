# RevenueCat Subscription Paywall Design

## Goal

Add the first implementation phase of an all-app GoFit subscription: a mandatory RevenueCat-backed modal paywall after onboarding, with a three-day introductory trial, a monthly plan at ₪15, and an annual plan at ₪150 selected by default.

## Product Rules

- The entire authenticated application requires the `premium` entitlement after onboarding.
- The monthly subscription costs ₪15 and automatically renews every month until cancellation.
- The annual subscription costs ₪150 and automatically renews every year until cancellation.
- Both plans advertise a three-day free trial. The store remains the authority for introductory-offer eligibility.
- The annual plan is selected by default and displays its effective ₪12.50 monthly price, ₪30 annual saving, and approximately 17% saving relative to twelve monthly renewals.
- Existing users without `premium` encounter the paywall on their next launch after this feature is enabled.
- Cancelling renewal preserves access through the paid entitlement expiration date.

## Delivery Boundary

This design deliberately separates implementation into two phases.

Phase 1, covered by the forthcoming implementation plan, installs and integrates the RevenueCat React Native SDK, adds the subscription domain boundary and provider, renders the mandatory modal paywall, supports purchase and restore actions, provides a development-only bypass, localizes the experience, and verifies the behavior with automated tests and Android compilation. Missing RevenueCat API keys or store offerings produce an explicit `unavailable` state rather than crashing or granting access.

Phase 2 begins after App Store Connect, Google Play Console, and RevenueCat are configured. It creates real products and three-day introductory offers, connects RevenueCat webhooks to Firebase, stores server-authoritative entitlements, protects paid backend operations, and completes Apple and Google sandbox lifecycle testing. A production release with mandatory subscription access is blocked until Phase 2 is complete.

## Architecture

The subscription integration has focused boundaries:

- `src/subscriptions/subscriptionConfig.ts` defines the `premium` entitlement, product identifiers `gofit_premium_monthly` and `gofit_premium_annual`, fallback display prices, trial duration, savings, and environment-key lookup.
- `src/subscriptions/subscriptionGateway.ts` defines store-independent subscription status, packages, purchase, restore, customer-login, customer-logout, and listener behavior.
- `src/subscriptions/revenueCatSubscriptionGateway.ts` is the only application-owned module importing `react-native-purchases`.
- `src/subscriptions/SubscriptionProvider.tsx` owns `checking`, `active`, `inactive`, and `unavailable` state; binds RevenueCat identity to Firebase UID; refreshes on foreground; and exposes purchase, restore, retry, and development-bypass actions.
- `src/subscriptions/SubscriptionPaywallModal.tsx` renders the approved non-dismissible modal and contains no RevenueCat-specific logic.
- `src/subscriptions/SubscriptionGate.tsx` renders the main application normally and places the modal above it when the user lacks an active entitlement.

`RootNavigator` continues to route unauthenticated users through Auth and incomplete profiles through Onboarding. For an authenticated user with completed onboarding, it mounts `AppTabs` through `SubscriptionGate`. This makes the Dashboard visible behind the paywall without exposing interactive controls: the overlay captures touches, background taps do nothing, and Android Back cannot dismiss it.

RevenueCat uses the Firebase UID as `appUserID`. A UID change triggers a RevenueCat login before entitlement state is trusted. Sign-out logs out the RevenueCat customer and clears subscription state. Customer-info updates and app foreground events refresh entitlement state so purchase, renewal, cancellation, expiration, and restoration become visible without restarting GoFit.

## Configuration and Store Data

Public RevenueCat SDK keys are supplied through Expo public environment configuration and exposed by `app.config.ts`. No secret store credentials, webhook secrets, or private API keys enter Expo public configuration, source control, logs, tests, or the Obsidian wiki.

Until offerings exist, the paywall displays the approved fallback ILS prices and explains that purchases are temporarily unavailable. Once an offering is returned, the UI uses the store package's localized price and currency rather than treating fallback strings as transaction data. Product identity is matched through the configured RevenueCat packages and product identifiers; the app never starts a purchase for a missing or mismatched package.

The RevenueCat Android integration requires a purchase-safe activity launch mode. GoFit's current `singleTask` activity configuration will change to `singleTop` so returning from a banking or verification app does not cancel the purchase flow.

## Modal Paywall Experience

The approved visual is a centered rounded card above the already-mounted Dashboard. The Dashboard is dimmed and visually softened but remains recognizable. There is no paywall route, close icon, dismiss gesture, outside-tap dismissal, or Back dismissal.

The card contains:

1. `GOFIT PREMIUM` label and a concise all-app value statement.
2. Annual and monthly plan selectors.
3. Annual `Выгоднее` badge, ₪12.50 monthly equivalent, and ₪30 saving.
4. A primary three-day-trial action whose post-trial renewal sentence follows the selected plan.
5. Restore Purchases, Terms, and Privacy actions.
6. Inline progress, unavailable, and recoverable-error states.
7. A visibly separate development-bypass action compiled into development behavior only.

Selecting the monthly plan changes the disclosure to ₪15 monthly automatic renewal. Selecting annual changes it to ₪150 yearly automatic renewal. The trial wording is shown only when the available store package represents the configured trial; before console configuration it is clearly preview copy paired with the unavailable purchase state.

The paywall follows the existing light/dark theme, typography tokens, safe areas, RTL logical layout conventions, and English, Russian, and Hebrew localization structure. The modal is scrollable on short screens and keeps the primary action and legal disclosures reachable with large font scaling.

## State and Data Flow

1. An authenticated, onboarded user causes `SubscriptionProvider` to identify the Firebase UID with RevenueCat.
2. The provider requests the current offering and customer info.
3. Active `premium` customer info renders the application without an overlay.
4. Inactive customer info renders the mandatory modal above the application.
5. Missing SDK configuration or offerings renders the same modal in `unavailable` mode.
6. A purchase action submits the currently selected RevenueCat package. While it is running, purchase and restore controls share one busy guard.
7. A successful result is accepted only when returned customer info contains active `premium`; the overlay then disappears.
8. A user-cancelled store sheet returns to the idle paywall without an error banner.
9. Restore refreshes RevenueCat customer info and removes the overlay only when `premium` is active.
10. Foreground and RevenueCat customer-info listener events reconcile the current state.

The development bypass is in-memory for the current application process and only available when `__DEV__` is true. It does not write a Firestore entitlement, alter RevenueCat customer info, or exist as a production action.

## Error Handling

- Missing public SDK key: return `unavailable` with localized setup-safe copy; do not initialize or throw during app startup.
- Missing or mismatched offering: show fallback plan presentation, disable purchase, keep restore and legal links available, and provide Retry.
- Network or store error: show an inline localized message and allow retry without unmounting the application.
- User cancellation: clear busy state with no error message.
- Purchase result without active `premium`: keep the modal visible and report that access could not be confirmed.
- Restore without active `premium`: keep the modal visible and report that no active subscription was found.
- Identity transition or sign-out: discard stale async results through request identity checks before they can update the next user's state.
- Listener and foreground overlap: serialize or deduplicate refresh work so stale requests cannot overwrite newer customer information.

## Testing and Verification

Automated tests will cover:

- configuration constants, annual savings, product matching, and renewal disclosure selection;
- gateway mapping for active, inactive, unavailable, cancellation, error, and restore results;
- provider initialization, Firebase UID transitions, sign-out, customer-info listener updates, foreground refresh, stale request protection, purchase, restore, retry, and development bypass;
- modal default annual selection, monthly switching, renewal copy, disabled/busy controls, unavailable and error messages, non-dismissal behavior, legal actions, and development-only bypass;
- gate behavior for existing inactive users, active subscribers, incomplete onboarding, and development bypass;
- localization key presence in English, Russian, and Hebrew.

Phase 1 acceptance commands are:

```powershell
npx tsc --noEmit
npx jest --runTestsByPath src\subscriptions\__tests__\subscriptionConfig.test.ts src\subscriptions\__tests__\revenueCatSubscriptionGateway.test.ts src\subscriptions\__tests__\SubscriptionProvider.test.tsx src\subscriptions\__tests__\SubscriptionPaywallModal.test.tsx src\subscriptions\__tests__\SubscriptionGate.test.tsx src\navigation\__tests__\RootNavigator.test.tsx --runInBand
$env:JAVA_HOME='C:\Program Files\Android\openjdk\jdk-21.0.8'; $env:Path="$env:JAVA_HOME\bin;$env:Path"; .\gradlew.bat --no-daemon :app:compileDebugKotlin
```

Phase 2 acceptance covers Apple Sandbox/TestFlight and Google Play license-test purchases, introductory-trial eligibility, automatic renewals, cancellation with retained access, expiration, grace and billing-retry states, pending Google transactions, restore on another device, refunds, revocation, duplicate webhook delivery, and server entitlement reconciliation.

## Obsidian Continuation Point

The durable continuation page is `wiki/concepts/gofit-subscriptions.md` in the GoFit Obsidian vault. It must record the approved product rules, RevenueCat decision, Phase 1/Phase 2 boundary, modal-overlay behavior, implementation status, verification results, and the exact next external-console steps. The wiki remains an orientation layer; current source and this repository specification remain authoritative.
