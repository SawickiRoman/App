# GoFit — Security & Anti-Fraud Hardening Plan

> **Suggested filename:** `gofit-security-hardening.md` (rename from `create-a-plan-for-graceful-zephyr.md`)

## Context

GoFit is a React Native / Expo fitness & nutrition app shipping to **EU + Israel** with a **paid subscription (7-day free trial → recurring)** within 6 months. Today it's an MVP with Firebase Auth (email/password + Google + Apple), Firestore + 1 Cloud Function (`getWeather`), and a free tier only.

Codebase exploration surfaced these critical gaps:

- ❌ **No Firebase App Check** — backend is wide-open to bots and tampered clients
- ❌ **No password strength / lockout / login throttling** — credential stuffing risk
- ❌ **No MFA, no session revocation, no re-auth gate** — account takeover blast radius is full
- ❌ **AsyncStorage stores PII unencrypted** (`gofit:profile`, weights, meal cache, verified-email flag)
- ❌ **Cloud Function `getWeather` is public + unauthenticated** — cost abuse vector
- ❌ **Firestore rules check ownership only** — no field validation, no write quotas, no bounds
- ❌ **No GDPR consent for special-category health data** (age, weight, height, dietary, biometric sync) — **blocks EU launch**
- ❌ **No data export, no account deletion** — GDPR Art. 15/17 + CCPA right-to-delete violations
- ❌ **No mobile tampering defenses** — no cert pinning, no root/jailbreak detection, no code obfuscation
- ❌ **No security tests** — no Firestore rules tests, no auth flow tests, no dependency scan
- ❌ **Subscription/IAP not yet planned** — when it ships, refund fraud, trial abuse, multi-account abuse will all hit at once
- ⚠️ **`.env` committed to the repo** (per `git status`) — keys may need rotation
- ⚠️ **`expo-secure-store` is installed but not used** — quick win available

The plan is organized as **9 sequential sessions**. Each session ends with a verification step before moving on. Mark each `- [ ]` complete as you go.

**Target timeline:** 5–6 weeks, working in roughly the same cadence as your existing session 1–11 history.

**Stack note:** All sessions assume continuing with Firebase (Auth, Firestore, Functions, App Check) and Expo SDK. No platform changes required.

---

## Session 0 — Audit & Secret Rotation (½ day, do first)

**Goal:** Establish a clean baseline before adding any defense — leaked keys are worthless to harden around.

- [ ] Audit `.env` history: `git log --all --full-history -- .env` — confirm whether it has been pushed
- [ ] Add `.env` to `.gitignore` if not already; remove from index with `git rm --cached .env`
- [ ] Rotate any key that has ever been committed:
  - [ ] Firebase Web API key — regenerate in Firebase console (low-risk; client key, but rotate to be clean)
  - [ ] OpenWeatherMap API key (`OWM_API_KEY` used in [functions/src/index.js](functions/src/index.js))
  - [ ] Google OAuth client IDs (Android / iOS / Web)
  - [ ] Sentry DSN (regenerate in Sentry project settings)
- [ ] Move secrets to Firebase Secret Manager for Cloud Functions; keep public-by-design keys (Firebase Web API key, Google client IDs, Sentry DSN) in `app.config.ts` as today
- [ ] Document the secret inventory: name → where stored → rotation owner → last rotated date (drop in `docs/security/secrets.md`)
- [ ] Run `npm audit --production` and `cd functions && npm audit` — record current vulnerability counts as a baseline
- [ ] Install one-time tooling: `firebase-tools` CLI (rules tests later), `eas` CLI (already used)

**Verification:** `git ls-files | grep .env` returns nothing; `firebase functions:secrets:access OWM_API_KEY` succeeds; npm audit baseline saved.

---

## Session 1 — Auth Hardening (account takeover defense — your #1 priority)

**Goal:** Make login and signup resistant to credential stuffing, brute force, and session hijacking.

**Critical files:** [src/services/auth.ts](src/services/auth.ts), [src/screens/auth/LoginScreen.tsx](src/screens/auth/LoginScreen.tsx), [src/screens/auth/SignUpScreen.tsx](src/screens/auth/SignUpScreen.tsx), [src/screens/auth/VerifyEmailGateScreen.tsx](src/screens/auth/VerifyEmailGateScreen.tsx), [src/navigation/RootNavigator.tsx](src/navigation/RootNavigator.tsx)

### 1.1 Firebase App Check (foundation for everything)

- [ ] Enable App Check in Firebase console (Auth, Firestore, Functions, Storage)
- [ ] Wire `firebase/app-check` in `src/services/firebase.ts` — Play Integrity provider on Android, App Attest on iOS, debug provider in dev
- [ ] Set Firestore rules to require `request.auth != null && request.app != null` once enforcement is on
- [ ] Add App Check token to all Cloud Function calls (`getWeather` first)

### 1.2 Password policy

- [ ] Add zxcvbn (or `@zxcvbn-ts/core`) for entropy scoring on signup + password change
- [ ] Enforce: min 12 chars, score ≥ 3, no email/nickname substring, not in haveibeenpwned k-anonymity list (call `https://api.pwnedpasswords.com/range/{first5sha1}` from client)
- [ ] Show real-time strength meter in [SignUpScreen.tsx](src/screens/auth/SignUpScreen.tsx)

### 1.3 Login throttling & lockout

- [ ] Track failed login attempts per email + per device in a Firestore `authAttempts` collection (TTL 24h)
- [ ] Cloud Function `recordLoginAttempt` — server-side; client cannot tamper
- [ ] After 5 fails in 15 min: require email-based "verify it's you" link before next attempt
- [ ] After 10 fails in 1 hour: temporary lockout 1h, surfaced in UI with cooldown timer

### 1.4 MFA (TOTP) — opt-in for v1, mandatory for premium in v2

- [ ] Enable MFA in Firebase Auth console (TOTP)
- [ ] Add "Two-factor authentication" toggle in [src/screens/more/](src/screens/more/) settings
- [ ] Enrollment flow: QR + recovery codes (10 single-use codes stored hashed in Firestore)
- [ ] Step-up auth: require MFA re-check before account-deletion, password change, payment method change

### 1.5 Session management

- [ ] Track active sessions in `users/{uid}/sessions/{sessionId}` (device name, last seen, IP region — NOT raw IP for GDPR)
- [ ] "Sign out all devices" action that calls Cloud Function to revoke refresh tokens (`admin.auth().revokeRefreshTokens(uid)`)
- [ ] Force re-auth (within last 5 min) before: email change, password change, account deletion, payment method change

### 1.6 Email verification hardening

- [ ] Replace 3-second polling in [VerifyEmailGateScreen.tsx](src/screens/auth/VerifyEmailGateScreen.tsx) with exponential backoff (1s → 30s) to reduce Auth API spam
- [ ] Cap unverified accounts to 7 days then auto-delete via scheduled function
- [ ] Block all Firestore writes for unverified users via rules (`request.auth.token.email_verified == true`)

**Verification:**

- [ ] Try 6 wrong logins → see lockout UI
- [ ] Enable MFA, log in → TOTP prompt appears
- [ ] "Sign out all devices" on phone A → phone B is logged out within 60s
- [ ] App Check off in console → all Firestore writes from app fail (then re-enable)

---

## Session 2 — Local Data Protection (health/PII privacy)

**Goal:** No sensitive data sits unencrypted on the device. Health + dietary data is GDPR special category.

**Critical files:** [src/services/auth.ts](src/services/auth.ts) (cache layer at lines 111–215), [src/services/profile.ts](src/services/profile.ts), [src/services/dashboard.ts](src/services/dashboard.ts), [src/services/dayMeals.ts](src/services/dayMeals.ts)

### 2.1 Encrypted storage migration

- [ ] Create `src/services/secureCache.ts` — wrapper using `expo-secure-store` (already in deps at `package.json:51`) for sensitive keys, AsyncStorage for non-sensitive UI prefs only
- [ ] Migrate these `gofit:*` keys to secure store:
  - [ ] `gofit:profile:*` (age, weight, height, dietary)
  - [ ] `gofit:weights:*`
  - [ ] `gofit:days:*` (meal entries — reveals eating habits)
  - [ ] `gofit:verifiedEmail` flag
  - [ ] Google Health OAuth token (already in secure store — confirm)
- [ ] One-time migration on app launch: read AsyncStorage → write secure store → delete AsyncStorage
- [ ] Keep in AsyncStorage: theme, language, week-start, last-seen-tab — non-sensitive UI state

### 2.2 Biometric app lock (opt-in)

- [ ] Add `expo-local-authentication` dependency
- [ ] Settings toggle: "Require Face ID / fingerprint to open GoFit"
- [ ] Lock screen on cold start + after 5 min background
- [ ] Fall back to device PIN; never bypass

### 2.3 Clear-on-logout

- [ ] On `signOut()`, purge ALL `gofit:*` keys from both AsyncStorage and SecureStore
- [ ] Wipe Firestore offline cache (`clearIndexedDbPersistence`)
- [ ] Reset Sentry user context

### 2.4 Sensitive logging audit

- [ ] Grep `console.log` + `console.error` across `src/` and `functions/src/` — remove anything logging email, uid, weight, meal data, tokens
- [ ] Confirm Sentry `sendDefaultPii: false` is set in [app.config.ts](app.config.ts) (it is — keep)
- [ ] Add Sentry `beforeSend` hook to scrub email/uid/weight/macros from breadcrumbs and event payloads

**Verification:**

- [ ] After signup, inspect device storage with `npx react-native log-android` + `adb shell run-as` — `gofit:profile` is not readable as plaintext
- [ ] Enable biometric lock, background app for 6 min → reopen prompts for biometric
- [ ] Log out → secure store entries gone (verify with debug screen or test)

---

## Session 3 — Server-Side Validation & Rate Limiting

**Goal:** Treat the client as hostile. Every Firestore write and every Cloud Function must validate, authorize, and rate-limit.

**Critical files:** [firestore.rules](firestore.rules), [functions/src/index.js](functions/src/index.js), [src/services/dayMeals.ts](src/services/dayMeals.ts), [src/services/profile.ts](src/services/profile.ts)

### 3.1 Firestore field-level validation

- [ ] Add `match /users/{uid}/profile/current` rule asserting types + bounds:
  - [ ] `age` is int 13–120
  - [ ] `heightCm` is number 50–250
  - [ ] `weightKg` is number 20–500
  - [ ] `desiredWeightKg` within ±50 kg of current
  - [ ] `activityLevel` in `['sedentary','light','moderate','very']`
  - [ ] `sex` in `['male','female','other']`
- [ ] `match /users/{uid}/days/{date}/meals/{mealId}`:
  - [ ] `grams` int 1–10000
  - [ ] `calories`, `proteinG`, `carbsG`, `fatG` non-negative, calories ≤ 50000
  - [ ] `mealType` in `['breakfast','lunch','dinner','snack']`
  - [ ] `name` is string ≤ 200 chars (no HTML — just deny `<` and `>`)
  - [ ] `createdAt` is server timestamp (use `request.time`)
- [ ] `match /users/{uid}/weights/{id}`: weight 20–500, date not in future, not > 5 years past
- [ ] `match /users/{uid}/settings`: enum-validate theme, language, weekStart

### 3.2 Cloud Functions hardening

- [ ] Convert `getWeather` from `onRequest` to `onCall` so it requires Firebase Auth + App Check token automatically
- [ ] Validate inputs strictly (already partially done with `Number.isFinite`)
- [ ] Add per-user rate limit: max 30 weather calls/hour, store counter in Firestore
- [ ] Cache weather response for 30 min per (lat, lon) rounded to 0.1° — slashes OWM cost
- [ ] Wrap with try/catch + Sentry capture; never leak stack traces in response body

### 3.3 Server-side write quotas (anti-inflation)

- [ ] New Cloud Function `onMealCreate` (Firestore trigger) — increments `users/{uid}/quotas/{YYYY-MM-DD}.mealCount`; if > 50 in a day, write security event and reject via callable wrapper
- [ ] Same pattern for water entries (max 100/day) and weight entries (max 5/day)
- [ ] Surface quota errors to client with friendly message; log abuse attempts

### 3.4 Input sanitization

- [ ] Strip control chars, normalize unicode (NFC) on all string fields client-side before write — `src/utils/sanitize.ts`
- [ ] Reject pathological inputs (10MB strings, deeply nested objects) — Firestore rules enforce 1MB/doc but limit string fields to 1000 chars
- [ ] Validate barcodes are EAN-13 / UPC-A format in [BarcodeScanScreen.tsx](src/screens/meal/BarcodeScanScreen.tsx) before lookup

**Verification:**

- [ ] Use Firebase Emulator + `@firebase/rules-unit-testing` to assert: writing `weightKg: 9999` is denied; writing `age: 200` is denied; unauthenticated `getWeather` is denied
- [ ] Manually try logging 51 meals in one day → 51st rejected with quota message

---

## Session 4 — Anti-Fraud & Subscription Protection

**Goal:** Prepare for the 7-day-trial subscription launch. The day you ship monetization, the abuse vectors switch on instantly.

**Critical files:** New — `src/services/subscription.ts`, `src/services/deviceFingerprint.ts`, `functions/src/billing.ts`

### 4.1 Device fingerprinting (foundation for fraud detection)

- [ ] Generate a stable, non-PII device ID using `expo-application` (`getInstallationIdAsync`) + `expo-device` model/OS — hashed with `expo-crypto`
- [ ] Store on first launch; survives app restarts but resets on uninstall (privacy-preserving)
- [ ] Send with auth events; Cloud Function records device → uid mapping in `deviceLinks/{deviceId}`

### 4.2 Free-trial abuse prevention

- [ ] Each `(deviceId, paymentMethodFingerprint)` pair can claim trial **once**
- [ ] Apple receipt: check `original_transaction_id` against Firestore `usedTrialReceipts/`
- [ ] Google Play: check `purchaseToken` ack + `linkedPurchaseToken` for upgrades
- [ ] If reused → no trial, immediate paid subscription required

### 4.3 IAP receipt validation (server-side, NEVER trust client)

- [ ] Use **RevenueCat** (recommended for cross-platform) OR roll your own with:
  - [ ] Apple `verifyReceipt` via App Store Server API (use App Store Server Notifications V2 webhooks)
  - [ ] Google Play Developer API `purchases.subscriptions.get`
- [ ] All entitlement decisions live server-side in Firestore `users/{uid}/entitlements/current` — client only reads
- [ ] Webhook-driven sync: subscribe to `DID_RENEW`, `DID_FAIL_TO_RENEW`, `REFUND`, `REVOKE`

### 4.4 Refund / chargeback handling

- [ ] On refund webhook → revoke entitlement, log event, optionally flag account for review
- [ ] Cooldown: refunded users can't claim a new trial for 12 months on same device/payment method
- [ ] Track `refundCount` per uid; >2 refunds in 6 months → require review before next subscription

### 4.5 Multi-account abuse signals

- [ ] Same device claiming trial under multiple accounts within 30 days → flag both
- [ ] Same payment method on multiple accounts → flag for review
- [ ] Build a `securityEvents/` collection — write here from server, never client; admin dashboard reads (Session 7)

### 4.6 Bounds & sanity checks (also fraud protection)

- [ ] Reject impossible weight changes (>5 kg/day) on client AND in rules
- [ ] Reject meals logged in the future or > 30 days past
- [ ] Reject barcode lookups > 100/hour per user (likely scraping)

**Verification:**

- [ ] Sandbox-purchase trial → confirm entitlement appears server-side
- [ ] Cancel + refund in App Store sandbox → entitlement revoked within 1 min
- [ ] Try claiming trial on second account same device → blocked with "trial already used"

---

## Session 5 — GDPR & Privacy Compliance (EU launch blocker)

**Goal:** Lawful basis to process special-category health data for EU users. Without this you cannot launch in the EU.

**Critical files:** New screens in `src/screens/auth/` and `src/screens/more/legal/`, `docs/legal/`

### 5.1 Legal documents

- [ ] Draft Privacy Policy covering: data collected, purposes, legal basis (Art. 9(2)(a) **explicit consent** for health data), retention, sub-processors (Firebase, Google, Apple, OpenFoodFacts, OpenWeatherMap, Sentry, RevenueCat), user rights, contact / DPO email
- [ ] Draft Terms of Service
- [ ] Host both on a public URL (GitHub Pages or your domain)
- [ ] Localize to EN / HE / RU (matches your i18n setup)

### 5.2 Consent flow

- [ ] On first signup: explicit, granular, **unticked-by-default** checkboxes:
  - [ ] "I accept the Terms of Service" (required)
  - [ ] "I consent to processing of my health data (weight, height, age, dietary, biometric sync) to provide personalized nutrition tracking" (required for app function)
  - [ ] "I consent to anonymized analytics" (optional — controls Sentry)
  - [ ] Health Connect / Apple Health permissions remain separate, OS-level
- [ ] Store consent record: timestamp, version of policy, IP region (not raw IP) → `users/{uid}/consents/`
- [ ] On policy update → re-prompt before next sensitive action

### 5.3 Data export (GDPR Art. 15 + CCPA right to know)

- [ ] Cloud Function `exportUserData` — returns ZIP (or JSON) with all `users/{uid}/**` data
- [ ] Trigger from Settings → "Download my data"
- [ ] Email link with 24-hour signed download URL via Firebase Storage
- [ ] Audit log every export request

### 5.4 Account deletion (GDPR Art. 17 + CCPA right to delete)

- [ ] Settings → "Delete my account" — requires re-auth + 14-day grace period (cancellable)
- [ ] Cloud Function deletes:
  - [ ] All `users/{uid}/**` Firestore docs (recursive)
  - [ ] Firebase Auth user
  - [ ] Sentry user data (best effort)
  - [ ] RevenueCat customer (if subscribed)
  - [ ] Anonymize references in `securityEvents/`, `deviceLinks/` (keep for fraud history but strip PII)
- [ ] Send confirmation email; keep deletion log for compliance audit

### 5.5 Age gating (under-16 in EU = parental consent required, EU GDPR Art. 8)

- [ ] DOB or "Are you 16+?" check at signup; reject under-16 OR add parental consent flow
- [ ] Some EU countries require 13/14/15 — pick highest (16) to be safe

### 5.6 DPIA & sub-processor inventory

- [ ] Create `docs/legal/dpia.md` — Data Protection Impact Assessment per ICO template; required because you process health data
- [ ] Sub-processor list with purpose + region (Frankfurt for Firestore = EU residency ✓)
- [ ] Document data retention: meals 5 years, weights 5 years, deleted accounts → 30 days then purged

### 5.7 Cookie/tracker consent (only if you ship a web companion later)

- [ ] Skip for native-only v1; flag as future task

**Verification:**

- [ ] Fresh signup → all consent screens appear, must tick to proceed
- [ ] "Download my data" → ZIP arrives, contains all expected fields
- [ ] "Delete my account" → after 14 days, all data gone; new signup with same email works
- [ ] Privacy policy reachable from Settings and from Auth screens

---

## Session 6 — Mobile Client Hardening (mobile tampering defense — your #3 priority)

**Goal:** Raise the bar against tampered, repackaged, or instrumented clients.

**Critical files:** [app.config.ts](app.config.ts), `android/app/proguard-rules.pro` (after `expo prebuild`), `src/services/integrity.ts` (new)

### 6.1 TLS certificate pinning

- [ ] Add `react-native-ssl-pinning` (or use `expo-network` + custom check)
- [ ] Pin: `*.firebaseio.com`, `firestore.googleapis.com`, `*.cloudfunctions.net`, `world.openfoodfacts.org`, your subscription webhook host
- [ ] Use 2 backup pins per host; rotate pins via OTA before cert expiry
- [ ] Document pin-rotation procedure in `docs/security/cert-pinning.md`

### 6.2 Root / jailbreak detection

- [ ] Add `jail-monkey` (or `react-native-device-info` checks for known root files)
- [ ] On detection: degrade gracefully (warn user, disable subscription purchase, allow read-only) — NOT hard-block (false positives on dev devices)
- [ ] Server-side: include integrity signal in App Check; flag account if mostly-rooted-device usage

### 6.3 Code obfuscation & hardening

- [ ] Confirm Hermes is enabled (it is by default on Expo SDK 50+) — Hermes bytecode is harder to reverse than JSC
- [ ] Android: enable ProGuard / R8 in release build (`android/app/build.gradle`)
- [ ] iOS: enable bitcode-stripping; `--strip-debug` symbols on release
- [ ] Strip `__DEV__` debug paths from release bundle (Metro does this; verify)

### 6.4 Anti-debugging signals

- [ ] Detect React Native debugger / Flipper attached in production builds — refuse subscription purchases if so
- [ ] Detect emulator (`expo-device.isDevice === false`) in production — flag, don't block (hurts CI/QA)

### 6.5 Play Integrity / App Attest enforcement

- [ ] Enable strict App Check enforcement once Session 1 has rolled out for 1 week (gives time to detect compatibility issues)
- [ ] Set Cloud Functions and Firestore to "Enforce" mode in Firebase console
- [ ] Add fallback: clients without integrity tokens get HTTP 401 with clear "please update the app" message

### 6.6 Tamper detection on critical writes

- [ ] Subscription purchase, password change, account deletion → must include valid App Check token
- [ ] Server logs the integrity verdict; security dashboard surfaces low-integrity sessions

**Verification:**

- [ ] Run app on rooted device → see degraded UI
- [ ] Try mitmproxy against pinned endpoint → connection refused
- [ ] Decompile release APK with `apktool` → JS bundle is Hermes bytecode, native code is obfuscated
- [ ] Disable Play Integrity in test → backend rejects writes

---

## Session 7 — Monitoring, Detection & Audit Logging

**Goal:** You need to _see_ abuse to respond to it. Build the eyes-and-ears layer.

**Critical files:** New — `functions/src/securityEvents.ts`, `src/services/auditLog.ts`

### 7.1 Security events log

- [ ] Firestore collection `securityEvents/` — only Cloud Functions can write, only admins can read
- [ ] Event types: `LOGIN_SUCCESS`, `LOGIN_FAIL`, `LOCKOUT`, `PASSWORD_CHANGED`, `MFA_ENROLLED`, `EMAIL_CHANGED`, `ACCOUNT_DELETED`, `SUBSCRIPTION_PURCHASED`, `REFUND`, `QUOTA_EXCEEDED`, `INTEGRITY_FAILED`, `DATA_EXPORT`, `IMPOSSIBLE_TRAVEL`
- [ ] Each event: `uid`, `timestamp`, `type`, `metadata`, `deviceId`, `ipRegion` (NOT raw IP), `appCheckVerdict`

### 7.2 Anomaly detection (rule-based, ML deferred)

- [ ] **Impossible travel**: login from regions > 1000 km apart within 1 hour → email user + log event
- [ ] **New device**: first login from a new device → email confirmation
- [ ] **Mass logout**: 5+ devices forced re-auth within 1 hour → flag account
- [ ] **Spike detection**: meal-write rate > 3σ above user's 30-day baseline → log

### 7.3 Sentry hardening

- [ ] Audit existing Sentry breadcrumbs — strip uid/email/weight/macros via `beforeSend`
- [ ] Set `tracesSampleRate: 0.1` for prod (cost control)
- [ ] Add tags: `appVersion`, `region`, `subscriptionStatus` (no PII) — useful for triage
- [ ] Configure Sentry to ignore `__DEV__` errors

### 7.4 Cost & abuse alerts

- [ ] Firebase Budget alerts: warn at 50%, 80%, 100% of monthly budget
- [ ] BigQuery export of Firestore + Functions usage — daily query for top 10 cost users; surface in admin dashboard
- [ ] Alert on `getWeather` cost > $X/day

### 7.5 Admin dashboard (lightweight)

- [ ] Single internal-only screen (`/admin`) gated by Firebase custom claim `admin: true`
- [ ] Tabs: recent security events, locked accounts, refund history, top-cost users, integrity-failure rates
- [ ] Export filtered events to CSV for incident review

### 7.6 Incident response runbook

- [ ] `docs/security/incident-response.md` — steps for: account takeover report, mass-abuse spike, leaked secret, GDPR data request, subpoena
- [ ] Contact list: who to wake up; vendor support emails (Firebase, Apple, Google, RevenueCat, Sentry)

**Verification:**

- [ ] Trigger 6 failed logins from VPN endpoint → security event logged
- [ ] Sign in from US then EU within 30 min → impossible-travel email arrives
- [ ] Admin dashboard loads, shows last 24h of events

---

## Session 8 — Security Testing & Continuous Verification

**Goal:** Make security regressions impossible to merge.

**Critical files:** New — `__tests__/security/`, `firestore.rules.test.ts`, GitHub Actions workflow

### 8.1 Firestore rules unit tests

- [ ] Add `@firebase/rules-unit-testing` to dev deps
- [ ] `firestore.rules.test.ts` covering every rule:
  - [ ] Authenticated owner can read/write their own docs ✓
  - [ ] Different uid is denied
  - [ ] Unauthenticated is denied
  - [ ] Out-of-bounds values rejected (`weightKg: -1`, `age: 200`, `mealType: 'XSS'`)
  - [ ] Server timestamp enforced
  - [ ] Quota over-limit blocked
- [ ] Run via Firebase Emulator in CI

### 8.2 Auth flow tests

- [ ] Lockout after 5 failed logins
- [ ] MFA enrollment + login
- [ ] Password reset flow + breach-list rejection
- [ ] Re-auth gate before sensitive actions
- [ ] Sign-out-all-devices revokes other sessions

### 8.3 Anti-fraud tests

- [ ] Trial-abuse: claim trial twice on same device → second blocked
- [ ] Receipt forgery: send fake Apple receipt → server rejects
- [ ] Quota: 51st meal/day → rejected
- [ ] Bounds: client and server both reject impossible weight changes

### 8.4 Privacy / GDPR tests

- [ ] Data export contains all expected collections
- [ ] Account deletion cleans every collection (write a sweep query)
- [ ] Consent-not-given cannot proceed past signup

### 8.5 Dependency & secret scanning

- [ ] `npm audit --audit-level=high` in CI; fail on new highs
- [ ] `cd functions && npm audit` likewise
- [ ] `gitleaks` or `trufflehog` action — fail PRs with committed secrets
- [ ] `eas build` runs OWASP Mobile Top 10 checklist (manual; documented in `docs/security/mobile-checklist.md`)

### 8.6 Penetration test checklist

- [ ] Self-pentest before EU launch — `docs/security/pentest-checklist.md` with: OWASP ASVS L1, Mobile Top 10, business-logic abuse cases
- [ ] Optional: external pentest before paid launch (~$3–5k for a small mobile app)

### 8.7 CI gates

- [ ] GitHub Actions: rules tests + auth tests + npm audit + secret scan must pass before merge to `main`
- [ ] Pre-commit hook: `gitleaks` scan on staged files

**Verification:**

- [ ] Full test suite green locally + in CI
- [ ] Intentional rule regression on a branch → CI blocks the PR
- [ ] Pen-test checklist all checked off (or documented exceptions)

---

## Cross-Cutting: Documentation Deliverables

By the end of Session 8 you should have:

- [ ] `docs/security/threat-model.md` — what we defend against, what we accept
- [ ] `docs/security/secrets.md` — secret inventory & rotation schedule
- [ ] `docs/security/cert-pinning.md` — pin rotation procedure
- [ ] `docs/security/incident-response.md` — runbook
- [ ] `docs/security/mobile-checklist.md` — OWASP Mobile Top 10 self-assessment
- [ ] `docs/security/pentest-checklist.md` — pre-launch pentest checklist
- [ ] `docs/legal/privacy-policy.md` (source of truth; published to web)
- [ ] `docs/legal/tos.md`
- [ ] `docs/legal/dpia.md` — Data Protection Impact Assessment
- [ ] `docs/legal/sub-processors.md`

---

## Existing utilities to reuse (don't reinvent)

- [src/services/auth.ts](src/services/auth.ts) — already has Google/Apple OAuth + AsyncStorage cache; extend, don't rewrite
- [firestore.rules](firestore.rules) — already enforces ownership; add field validation in Session 3
- [functions/src/index.js](functions/src/index.js) — already uses `defineSecret` for OWM key; extend the pattern
- `expo-secure-store@15.0.8` — already in deps, just unused (Session 2.1)
- `expo-crypto@15.0.8` — already in deps; use for device fingerprint hashing (Session 4.1)
- `@sentry/react-native@7.2.0` — already wired with `sendDefaultPii: false`; just add scrubbing hook (Session 2.4)

---

## Suggested execution order (priority-weighted)

Based on your stated priorities (account takeover, privacy, mobile tampering) AND the EU+subscription launch:

1. **Session 0** — must be first (clean baseline)
2. **Session 1** — auth hardening (top priority)
3. **Session 3** — server-side validation (foundation for 4 + 7)
4. **Session 5** — GDPR (EU launch blocker — do BEFORE shipping to EU)
5. **Session 2** — local data protection (privacy)
6. **Session 4** — anti-fraud / subscription (do BEFORE turning on payments)
7. **Session 6** — mobile hardening (priority #3)
8. **Session 7** — monitoring (deploy alongside launch)
9. **Session 8** — testing (continuous, but formalize last)

Sessions 2, 5, and 6 can run in parallel worktrees if you want to compress the timeline (per your existing worktree workflow).

---

## Verification (overall plan completion)

Before declaring "GoFit is launch-ready for EU + paid subscription":

- [ ] All 9 sessions' verification steps pass
- [ ] External pentest report shows no critical or high findings (or accepted with rationale)
- [ ] Privacy policy + ToS published and linked from app
- [ ] Test sub-account purchase → cancel → refund cycle in Apple/Google sandbox
- [ ] Live EU user signup runs through the full consent + verify-email + first-meal flow without errors
- [ ] Sentry shows < 0.1% error rate over a 7-day soak
- [ ] Security events dashboard is live and reviewed daily for first 2 weeks of launch
