# Plan: Google Health API Integration (GoFit)

## Context

GoFit (RN/Expo, Firebase backend) currently tracks meals, water, weight, and weather. The user wants to enrich the dashboard with wearable data from **Fitbit and Google Pixel devices** by integrating the new **Google Health API** — Google's modernized successor to the Fitbit Web API (legacy Fitbit Web API turns down September 2026).

The integration must:

1. Pull all available read-supported data types (activity, body, heart rate, sleep, nutrition, etc.).
2. Present the user with an explicit in-app permission/consent flow before connecting.
3. Display synced metrics on the existing dashboard alongside manually-tracked data.
4. Use **Google OAuth 2.0** (per Google Health API spec — legacy Fitbit Authorization is removed).

The codebase is well-prepared: the empty `ConnectionsStack` and `healthSamples` Firestore collection rules are already in place, and the OAuth/Firebase plumbing used for sign-in can be reused.

> **Important caveat (must surface to user before implementation):** All Google Health API scopes are classified as **Restricted** by Google. This requires a **privacy + security review by Google** (multi-week process, similar to Google Sign-In sensitive scope verification) before the OAuth client can be used by users outside the test users list. Plan accordingly.

---

## Architecture Overview

```
┌────────────────────────┐       ┌──────────────────────────────┐
│  RN/Expo client        │       │  Firebase / Cloud Functions  │
│  ─────────────────     │       │  ──────────────────────────  │
│  ConnectionsListScreen │──┐    │  exchangeGoogleHealthCode    │
│  GoogleHealthConnect   │  │    │  (server-side token exchange)│
│  useGoogleHealthAuth() │  │OAuth│ stores refresh_token        │
│         │              │  └────▶│ in users/{uid}/connections/ │
│         ▼              │       │       google-health (priv.) │
│  expo-auth-session     │       │                              │
│  PKCE + scopes         │       │  syncGoogleHealth (callable) │
│         │              │       │  ─ uses stored refresh_token │
│         ▼              │       │  ─ calls Google Health REST  │
│  short-lived access    │       │  ─ writes healthSamples/*    │
│  token + auth code ────┼──────▶│                              │
│                        │       │  googleHealthWebhook (HTTP)  │
│  Dashboard reads       │◀──────│  ─ receives push events      │
│  healthSamples/*       │       │  ─ triggers syncGoogleHealth │
│  via existing          │       │                              │
│  subscribeTo* pattern  │       └──────────────────────────────┘
└────────────────────────┘
```

**Why this split:** Google OAuth refresh tokens require a `client_secret` to redeem. Secrets must never live on a mobile client — token exchange and all subsequent Google Health API calls happen in **Cloud Functions**. The client only handles the consent UX and reads synced data from Firestore.

---

## Data Types to Sync (MVP, Q2 2026 read-supported)

Per the Google Health API roadmap, sync the following on first-connect and incrementally thereafter:

| Bundle               | Fields                                                                                                                   | Firestore path                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Activity & Fitness   | steps, distance, floors, active minutes, active zone minutes, sedentary period, exercise sessions, goals, lifetime stats | `healthSamples/activity/{dateKey}`                                                                                 |
| Body                 | weight, body fat, BMI                                                                                                    | `healthSamples/body/{dateKey}` (also mirror weight to existing `weights/{dateKey}` with `source: 'google_health'`) |
| Heart Rate           | resting HR, daily HR, HR zones, HRV, time in zones                                                                       | `healthSamples/heartRate/{dateKey}`                                                                                |
| Oxygen / Respiration | SpO2, respiratory rate                                                                                                   | `healthSamples/respiratory/{dateKey}`                                                                              |
| Body Temperature     | skin temp, core body temp, sleep temp derivations                                                                        | `healthSamples/temperature/{dateKey}`                                                                              |
| ECG / IRN            | ECG readings, irregular rhythm notifications                                                                             | `healthSamples/cardiac/{dateKey}`                                                                                  |
| Sleep                | duration, stages, score                                                                                                  | `healthSamples/sleep/{dateKey}`                                                                                    |
| Nutrition            | food logs, hydration logs                                                                                                | merged into existing `days/{dateKey}` (with `source: 'google_health'` flag on entries)                             |
| VO2 Max              | VO2 max, run VO2 max                                                                                                     | `healthSamples/vo2/{dateKey}`                                                                                      |

**Stream choice:** prefer the **Reconciled Stream** (per Google docs) — it deduplicates across sources and matches what users see in the Fitbit app. Fall back to the first-party stream where reconciled is not yet available.

Write/sync-back support (Q2/Q3 roadmap) is **out of scope for MVP** — read-only first.

---

## Implementation Plan (Beads epic + sub-tasks)

### Epic

`bd create -t epic --title "Google Health API integration" --description "Connect GoFit to Google Health API (formerly Fitbit Web API) for activity, body, HR, sleep, and nutrition data. Read-only MVP, OAuth 2.0, Cloud Functions for token security."`

### Sub-tasks (ordered; each is a beads task with TDD)

#### Phase A — Foundation & OAuth

**A1. Google Cloud Console setup (manual, document only)** — `task`

- Enable Google Health API in the existing GoFit GCP project.
- Create a new OAuth 2.0 Client ID (separate from Sign-In client) for Health scopes.
- Register redirect URIs: `com.gofit.app:/oauth2redirect/google-health` (mobile) + `https://auth.expo.io/...` (Expo dev).
- **Initiate Restricted-Scope verification submission** with privacy policy URL — flag long lead time.
- Persist client ID in `.env` as `GOOGLE_HEALTH_CLIENT_ID`; client secret in Cloud Function config (`firebase functions:config:set googlehealth.client_secret=...`).

**A2. Firestore schema & rules** — `task`

- Add to [firestore.rules](firestore.rules): `users/{userId}/connections/{provider}` — read/write owner-only, but mark `refresh_token` field as **server-write only** by reading via Cloud Function (rules: `allow read: if isOwner; allow write: if false;`).
- Confirm existing `healthSamples/{sampleId}` rule (line 36) — fine as-is.
- Define types in [src/types/firestore.ts](src/types/firestore.ts):
  - `HealthConnectionDoc { provider: 'google-health'; status: 'connected'|'revoked'|'error'; connectedAt; lastSyncedAt; scopes: string[]; }`
  - `HealthSampleDoc { type; date; payload: Record<string, unknown>; source: 'google_health'; reconciled: boolean; syncedAt; }`

**A3. Cloud Function: `exchangeGoogleHealthCode` (callable)** — `task`

- Input: `{ code, codeVerifier, redirectUri }` (client sends after OAuth code grant).
- Calls Google's `https://oauth2.googleapis.com/token` with `client_id` + `client_secret` + PKCE verifier → receives `{ access_token, refresh_token, expires_in, scope }`.
- Writes `users/{uid}/connections/google-health` with refresh token (encrypted via Cloud KMS or Firebase Functions secret manager) + scopes + `status: 'connected'`.
- Returns `{ ok: true, scopes }` to client (never the tokens).
- Add to [functions/src/index.js](functions/src/index.js).
- Tests: mock fetch, assert token written to correct doc path; unauthenticated rejected.

**A4. Client OAuth hook `useGoogleHealthAuth`** — `task`

- New file: `src/hooks/useGoogleHealthAuth.ts`.
- Mirror pattern from [src/hooks/useGoogleSignIn.ts](src/hooks/useGoogleSignIn.ts) but use `expo-auth-session`'s generic provider (not the Google Sign-In one — different client + different scopes).
- Build `AuthRequest` with PKCE, `responseType: 'code'`, scopes for ALL data bundles (see scopes list in next sub-task).
- On success → call `exchangeGoogleHealthCode` callable with `{ code, codeVerifier, redirectUri }`.
- Returns `{ connect, disconnect, status, error }`.

**A5. Scope constants** — `task`

- New file: `src/services/googleHealth/scopes.ts`.
- Export the full read-scope list from Google Health API docs (e.g., `https://www.googleapis.com/auth/health.activity.read`, `health.body.read`, `health.heart_rate.read`, `health.sleep.read`, `health.nutrition.read`, etc. — exact identifiers verified against current docs at implementation time via Context7 / Google's docs).
- Single source of truth used by both client (`useGoogleHealthAuth`) and server (`exchangeGoogleHealthCode` validation).

#### Phase B — Sync Engine

**B1. Cloud Function: `syncGoogleHealth` (callable + scheduled)** — `task`

- Input: `{ uid, since? }` — defaults to last-synced timestamp from `connections` doc.
- Reads refresh token, exchanges for access token (with refresh logic + retry on `invalid_grant`).
- Iterates over each data type, calls Google Health REST `list` and `batchGet` endpoints with `since` filter and `rollUp` pagination.
- Prefers reconciled stream where available.
- Writes to `users/{uid}/healthSamples/{type}/{dateKey}` with `merge: true` and `source: 'google_health'`, `reconciled: bool`.
- Updates `users/{uid}/connections/google-health.lastSyncedAt`.
- Handles errors per type (don't fail whole sync if one bundle errors — record in `connections.errors[]`).
- Add to [functions/src/index.js](functions/src/index.js).
- Tests: mock Google Health responses for each data type, assert correct Firestore writes.

**B2. Webhook receiver `googleHealthWebhook` (HTTP, public)** — `task`

- HTTP Cloud Function to accept Google Health push notifications.
- Verifies the request signature per Google's webhook auth spec.
- Looks up user by Google subject ID → triggers `syncGoogleHealth` for that user (only the changed data type, not full sync).
- Auto-subscribes on connect (in `exchangeGoogleHealthCode` Phase A3 follow-up — register webhook URL with Google after token exchange).

**B3. Scheduled sync job** — `task`

- Pub/Sub triggered Cloud Scheduler function: nightly delta sync for all connected users (safety net for missed webhooks).
- Backoff + rate-limit awareness.

#### Phase C — Client UI

**C1. ConnectionsListScreen UI** — `task`

- Modify [src/screens/connections/ConnectionsListScreen.tsx](src/screens/connections/ConnectionsListScreen.tsx) (currently empty).
- List card: "Google Health (Fitbit & Pixel)" with status pill (`Not connected` / `Connected` / `Error`).
- Tap → navigate to `GoogleHealthConnect` route.
- Reads from `users/{uid}/connections/google-health` via real-time listener.

**C2. GoogleHealthConnect permission screen** — `task`

- New screen: `src/screens/connections/GoogleHealthConnectScreen.tsx`.
- Pre-OAuth consent UI explains exactly what GoFit will read (steps, sleep, HR, etc.) and link to privacy policy. **This is the in-app permission prompt** the user requested — it appears BEFORE the Google OAuth screen, so the user knows what's coming.
- "Connect" button → `useGoogleHealthAuth().connect()`.
- After success → success state + "Sync now" + "Disconnect" buttons.
- Disconnect → calls `revokeGoogleHealth` callable (revokes Google token + clears `connections` doc).
- Add route to [src/navigation/ConnectionsStack.tsx](src/navigation/ConnectionsStack.tsx).
- i18n strings in [src/i18n/en.json](src/i18n/en.json).

**C3. Client service `src/services/googleHealth.ts`** — `task`

- `subscribeToHealthConnection(uid, cb)` — listen to connection doc.
- `subscribeToHealthSamplesForDay(uid, dateKey, cb)` — listen across all `healthSamples/*/{dateKey}` paths.
- `triggerSync(uid)` — calls `syncGoogleHealth` callable.
- `disconnect(uid)` — calls `revokeGoogleHealth` callable.
- Follows subscription + AsyncStorage cache pattern from [src/services/dashboard.ts](src/services/dashboard.ts).

**C4. Dashboard surfacing** — `task`

- Modify [src/screens/dashboard/DashboardScreen.tsx](src/screens/dashboard/DashboardScreen.tsx).
- Add `<StepsCard />`, `<HeartRateCard />`, `<SleepCard />` components rendered conditionally if connection is active and data exists for the selected date.
- Auto-add `activeCalories` from health data into the calorie balance (with a "Burned (Fitbit)" line in the donut tooltip).
- "Last synced X min ago — Sync now" badge.
- Components live in `src/components/health/`.

**C5. MoreScreen entry point** — `task`

- Optional shortcut in [src/screens/more/MoreScreen.tsx](src/screens/more/MoreScreen.tsx) under a "Connections" row that deep-links to ConnectionsList. (Tab already exists, so this is just a discoverability aid.)

#### Phase D — Hardening

**D1. Token refresh + revocation handling** — `task`

- Cloud Function logic to handle `invalid_grant` (user revoked from Google account) → set `connections.status = 'revoked'`, surface in client UI as "Reconnect required".
- Auto-clear stale tokens.

**D2. Error / empty states** — `task`

- Client: graceful UI when no data yet, sync in progress, sync failed.
- Surface partial-sync errors from `connections.errors[]`.

**D3. E2E + manual verification** — `task`

- Test connect flow on Android (real Pixel/Fitbit account) and iOS.
- Verify webhook fires within seconds of new data on the wearable.
- Verify revoke from Google account → app correctly surfaces revoked state.

---

## Critical Files

### Modify

- [firestore.rules](firestore.rules) — add `connections/{provider}` rule
- [functions/src/index.js](functions/src/index.js) — add 4 functions (exchange, sync, webhook, revoke)
- [functions/package.json](functions/package.json) — add `googleapis` or raw fetch + `crypto` for KMS if needed
- [src/types/firestore.ts](src/types/firestore.ts) — `HealthConnectionDoc`, `HealthSampleDoc`
- [src/screens/connections/ConnectionsListScreen.tsx](src/screens/connections/ConnectionsListScreen.tsx)
- [src/navigation/ConnectionsStack.tsx](src/navigation/ConnectionsStack.tsx)
- [src/screens/dashboard/DashboardScreen.tsx](src/screens/dashboard/DashboardScreen.tsx)
- [src/screens/more/MoreScreen.tsx](src/screens/more/MoreScreen.tsx)
- [src/i18n/en.json](src/i18n/en.json) (and other locales)
- [app.config.ts](app.config.ts) — add `googleHealthClientId` to `extra`
- `.env` / EAS secrets — `GOOGLE_HEALTH_CLIENT_ID`, server-side `GOOGLE_HEALTH_CLIENT_SECRET`

### Create

- `src/hooks/useGoogleHealthAuth.ts`
- `src/services/googleHealth.ts`
- `src/services/googleHealth/scopes.ts`
- `src/screens/connections/GoogleHealthConnectScreen.tsx`
- `src/components/health/StepsCard.tsx`
- `src/components/health/HeartRateCard.tsx`
- `src/components/health/SleepCard.tsx`

### Reuse (don't reinvent)

- [src/hooks/useGoogleSignIn.ts](src/hooks/useGoogleSignIn.ts) — OAuth pattern reference
- [src/services/dashboard.ts](src/services/dashboard.ts) — `subscribeTo*` + cache pattern
- [src/services/weather.ts](src/services/weather.ts) — Cloud Function HTTP pattern
- [src/services/dayMeals.ts](src/services/dayMeals.ts) — atomic Firestore merge / increment pattern
- [src/services/firebase.ts](src/services/firebase.ts) — Firebase init (no changes)

---

## Verification

For each TDD task:

- Functions: `cd functions && npm test` — Jest with mocked fetch + Firestore admin.
- Client: `npm test` — extend [src/services/**tests**](src/services) with `googleHealth.test.ts`.
- Lint/type: `npm run typecheck && npm run lint`.

End-to-end (after Phase C):

1. `npm start` (Expo dev server) on physical Android with a real Fitbit/Pixel account.
2. Open Connections tab → tap Google Health → see consent screen → tap Connect → complete Google OAuth → return to app.
3. Verify `users/{uid}/connections/google-health` doc exists in Firebase console with `status: 'connected'`.
4. Trigger manual sync → verify `healthSamples/*` populated with today's data.
5. Open Dashboard → see steps/HR/sleep cards rendered.
6. Generate new activity on the wearable → within a minute, webhook should auto-sync (verify `lastSyncedAt` updates).
7. Disconnect from in-app → verify connection doc cleared and OAuth grant revoked at https://myaccount.google.com/permissions.
8. Repeat on iOS.

---

## Open Questions / Decisions to Confirm Before Phase A

1. **Privacy review timing**: Google's Restricted-scope review is multi-week. Should we (a) develop fully against test users first, then submit, or (b) submit privacy/security artifacts early in parallel with development? Recommendation: (b).
2. **Token encryption at rest**: Plain Firestore (relying on Google's encryption) or extra layer via Cloud KMS? Recommendation: KMS for refresh tokens, given Restricted-scope sensitivity.
3. **Read-only MVP confirmed?** Plan assumes yes. Write-back (Q2 2026 roadmap items: writing food logs, exercise, water back to Google Health) deferred to a follow-up epic.
4. **Webhook hosting**: Cloud Function HTTP trigger requires the Firebase project on the Blaze (pay-as-you-go) plan. Confirm billing posture.
5. **Existing Fitbit Web API integration?** None found in the codebase, so this is a greenfield integration — no migration path needed.

---

## Risks

- **Restricted scope verification delay** could block production launch. Mitigate by submitting early.
- **Reconciled stream availability** varies by data type at Q2 2026 — fall back gracefully.
- **API instability** — Google explicitly warns the API is evolving through end of May 2026 with possible breaking changes. Pin to stable versions where available; isolate Google calls to a single adapter file (`functions/src/googleHealth/client.js`) to localize churn.
- **Webhook signature verification** — easy to skip during dev; must be enforced before production to prevent forged sync triggers.
