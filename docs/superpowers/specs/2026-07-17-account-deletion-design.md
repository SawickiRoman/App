# Immediate Account Deletion Design

**Date:** 2026-07-17

## Goal

Add an in-app account deletion action at the bottom of the More screen. After one explicit confirmation, deletion immediately and permanently removes the signed-in user's GoFit account and associated data.

## User Experience

- Add a destructive `Delete account` row as the final item in the More screen danger-zone card, below `Log Out` and `Sign out all devices`.
- Pressing the row opens a localized native confirmation alert.
- The alert explains that deletion permanently removes the account and completely erases GoFit data, cannot be undone, and does not cancel an active Apple App Store or Google Play subscription.
- The alert has two actions: localized `Cancel` and destructive `Delete account`.
- Confirmation alone is sufficient; the app does not request password entry or reauthentication.
- While the request is in progress, repeated account-deletion attempts are blocked.
- On success, the app returns to the unauthenticated flow.
- On failure, the account remains signed in and a localized error is shown so the user can retry.

## Architecture

### Mobile client

Create a focused account-deletion service that invokes an authenticated Firebase callable in the existing `europe-west3` Functions region. The service owns the successful local cleanup sequence rather than placing deletion details in the More screen.

After the callable succeeds, local cleanup will:

1. cancel scheduled water reminders;
2. cancel the scheduled weight reminder;
3. remove local GoFit application data from AsyncStorage;
4. clear the secure local session identifier; and
5. sign out the local Firebase session so navigation returns to authentication.

Remote deletion must finish before local cleanup begins. If the callable fails, local data and authentication remain intact. Local cleanup is best-effort after confirmed remote deletion: independent cleanup operations should be attempted even if another cleanup operation fails, and Firebase sign-out must still be attempted.

The More screen remains responsible only for presenting the confirmation, preventing duplicate presses, invoking the service, and presenting an error.

### Firebase backend

Add an `deleteAccount` callable function with App Check enforcement in `europe-west3`. It requires both `request.auth.uid` and a valid App Check token and never accepts a caller-supplied UID.

The function performs synchronous deletion in this order:

1. recursively delete `users/{uid}`, including every nested subcollection;
2. delete backend records directly keyed by the UID, including legacy entitlement or tester-access documents if present;
3. delete backend subscription records whose owner UID matches the authenticated user, if such legacy records exist; and
4. delete the Firebase Auth user.

No email, UID, subscription token, or deleted personal data is written to logs. Missing optional legacy records are treated as already deleted.

Firestore cleanup occurs before Auth deletion. Therefore, a Firestore failure leaves the account available for retry. If Auth deletion fails after Firestore cleanup, the function reports an error and the still-authenticated user may retry; repeated cleanup is idempotent.

## Data Scope

Deletion includes:

- the Firebase Authentication user;
- the top-level `users/{uid}` document;
- all user subcollections, including profile, settings, days, weights, health samples, premade dishes, sessions, and security events;
- backend-only records owned by or keyed to that UID; and
- local GoFit caches, reminder settings, walkthrough state, scheduled water reminders, scheduled weight reminders, and the secure session identifier on the current device.

Global curated food/menu data and anonymous feedback email records are not user-owned and are not deleted. App-store purchase history and subscription cancellation remain controlled by Apple or Google and cannot be erased or canceled by this flow.

## Localization and Accessibility

Add complete English, Russian, and Hebrew strings for the row, confirmation title, warning body, destructive confirmation action, and failure message. The row continues to use the existing accessible button semantics and destructive color treatment. The native alert exposes localized actions through platform accessibility behavior.

## Error Handling

- Reject unauthenticated or App Check-invalid callable requests.
- Do not remove local state when remote deletion fails.
- Prevent duplicate requests while deletion is running.
- Show a specific localized account-deletion failure message rather than silently failing.
- Treat already-absent remote data as success so retrying is safe.
- Attempt all local cleanup steps after remote success and always attempt local sign-out.

## Testing

Use test-driven development for every behavior.

- Backend tests verify authentication and App Check requirements, recursive deletion, owned backend-record deletion, Auth deletion ordering, idempotent missing records, and failure propagation.
- Service tests verify callable configuration, that local cleanup starts only after remote success, that reminders and GoFit AsyncStorage data are cleared, and that sign-out is attempted even when another local cleanup step fails.
- More screen tests verify final-row placement, localized confirmation, cancellation, destructive confirmation, duplicate-request prevention, success, and failure messaging.
- Translation resources remain valid JSON and contain all required strings in English, Russian, and Hebrew.
- Final verification runs targeted Jest tests for the new backend, service, and More screen behavior plus `npx tsc --noEmit`.

## Non-Goals

- A grace period, soft deletion, or account recovery.
- Password re-entry or provider reauthentication.
- Exporting account data before deletion.
- Canceling or refunding an Apple App Store or Google Play subscription.
- Adding a separate account-management screen.
