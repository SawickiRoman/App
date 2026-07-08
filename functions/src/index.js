const crypto = require('node:crypto');
const admin = require('firebase-admin');
const { GoogleAuth } = require('google-auth-library');
const { HttpsError, onCall } = require('firebase-functions/v2/https');
const { onMessagePublished } = require('firebase-functions/v2/pubsub');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineString } = require('firebase-functions/params');
const {
  DEFAULT_TIME_ZONE,
  carryForwardMissingWeightsForAllUsers,
} = require('./weightCarryForward');

admin.initializeApp();

const db = admin.firestore();
const feedbackRecipientEmail = defineString('FEEDBACK_RECIPIENT_EMAIL', {
  default: 'contact@gofit.app',
});

const REGION = 'europe-west3';
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * ONE_DAY_MS;
const SIXTY_DAYS_MS = 60 * ONE_DAY_MS;
const UNVERIFIED_ACCOUNT_MAX_AGE_MS = 7 * ONE_DAY_MS;
const FEEDBACK_MAX_LENGTH = 500;
const FEEDBACK_MAIL_COLLECTION = 'mail';
const FEEDBACK_EMAIL_SUBJECT = 'GoFit feedback';
const ANDROID_PACKAGE_NAME = 'com.gofit.app';
const ANDROID_PUBLISHER_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const GOOGLE_PLAY_RTDN_TOPIC = 'google-play-rtdn';
const GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION = 'googlePlaySubscriptions';
const TESTER_ACCESS_COLLECTION = 'testerAccess';
const USER_ENTITLEMENTS_COLLECTION = 'userEntitlements';
const ALLOWED_ANDROID_SUBSCRIPTION_PRODUCTS = new Set(['premium_monthly', 'premium_yearly']);
const PURCHASE_TOKEN_PATTERN = /^[A-Za-z0-9._:-]{20,4096}$/;
const ENTITLEMENT_STATUS = Object.freeze({
  FREE: 'free',
  PREMIUM: 'premium',
  TESTER: 'tester',
});
const ENTITLEMENT_SOURCE = Object.freeze({
  NONE: 'none',
  GOOGLE_PLAY: 'google_play',
  MANUAL_TESTER: 'manual_tester',
});
const GOOGLE_PLAY_PREMIUM_STATES = new Set([
  'SUBSCRIPTION_STATE_ACTIVE',
  'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
]);
const GOOGLE_PLAY_CANCELED_STATES = new Set(['SUBSCRIPTION_STATE_CANCELED']);

let googleAuthClientPromise;

function requireAuth(request) {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
}

function requireAppCheck(request) {
  if (!request.app) {
    throw new HttpsError('failed-precondition', 'A valid App Check token is required.');
  }
}

function hashValue(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function requireAdmin(request) {
  if (request.auth?.token?.admin !== true) {
    throw new HttpsError('permission-denied', 'Admin privileges are required.');
  }
}

function getGoogleAuthClient() {
  if (!googleAuthClientPromise) {
    googleAuthClientPromise = new GoogleAuth({
      scopes: [ANDROID_PUBLISHER_SCOPE],
    }).getClient();
  }

  return googleAuthClientPromise;
}

function normalizePackageName(packageName) {
  if (packageName !== ANDROID_PACKAGE_NAME) {
    throw new HttpsError('invalid-argument', 'A valid Android package name is required.');
  }

  return packageName;
}

function normalizeProductId(productId) {
  if (typeof productId !== 'string' || !ALLOWED_ANDROID_SUBSCRIPTION_PRODUCTS.has(productId)) {
    throw new HttpsError('invalid-argument', 'A valid subscription product ID is required.');
  }

  return productId;
}

function normalizePurchaseToken(purchaseToken) {
  if (typeof purchaseToken !== 'string') {
    throw new HttpsError('invalid-argument', 'A valid purchase token is required.');
  }

  const trimmed = purchaseToken.trim();
  if (!PURCHASE_TOKEN_PATTERN.test(trimmed)) {
    throw new HttpsError('invalid-argument', 'A valid purchase token is required.');
  }

  return trimmed;
}

function normalizeUid(uid) {
  if (typeof uid !== 'string' || !uid.trim() || uid.length > 128) {
    throw new HttpsError('invalid-argument', 'A valid user ID is required.');
  }

  return uid.trim();
}

function parseTimeMillis(value) {
  if (value == null) {
    return null;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (typeof value.toMillis === 'function') {
    const parsed = value.toMillis();
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (typeof value.__timestamp === 'number') {
    return value.__timestamp;
  }

  if (typeof value._seconds === 'number') {
    return value._seconds * 1000 + Math.floor((value._nanoseconds || 0) / 1_000_000);
  }

  return null;
}

function timestampFromMillis(milliseconds) {
  return Number.isFinite(milliseconds) ? admin.firestore.Timestamp.fromMillis(milliseconds) : null;
}

function isoFromMillis(milliseconds) {
  return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : null;
}

function normalizeTesterExpiry(value) {
  if (value == null || value === '') {
    return null;
  }

  const milliseconds = parseTimeMillis(value);
  if (!Number.isFinite(milliseconds)) {
    throw new HttpsError('invalid-argument', 'A valid tester access expiry is required.');
  }

  return milliseconds;
}

function getPurchaseLineItems(purchase) {
  return Array.isArray(purchase?.lineItems) ? purchase.lineItems : [];
}

function getMatchingLineItems(purchase, productId) {
  return getPurchaseLineItems(purchase).filter((lineItem) => lineItem?.productId === productId);
}

function getMaxExpiryMillis(lineItems) {
  const expiryTimes = lineItems
    .map((lineItem) => parseTimeMillis(lineItem?.expiryTime))
    .filter((milliseconds) => Number.isFinite(milliseconds));

  return expiryTimes.length ? Math.max(...expiryTimes) : null;
}

function isGooglePurchaseEntitling({ subscriptionState, expiresAtMillis }, now = Date.now()) {
  if (GOOGLE_PLAY_PREMIUM_STATES.has(subscriptionState)) {
    return true;
  }

  return (
    GOOGLE_PLAY_CANCELED_STATES.has(subscriptionState) &&
    Number.isFinite(expiresAtMillis) &&
    expiresAtMillis > now
  );
}

function toStoredLineItems(lineItems) {
  return lineItems.map((lineItem) => ({
    productId: lineItem.productId || null,
    expiryTime: lineItem.expiryTime || null,
    basePlanId: lineItem.offerDetails?.basePlanId || null,
    offerId: lineItem.offerDetails?.offerId || null,
  }));
}

function normalizeGooglePurchase(purchase, productId, now = Date.now()) {
  if (purchase?.packageName && purchase.packageName !== ANDROID_PACKAGE_NAME) {
    throw new HttpsError('failed-precondition', 'Google Play returned a different package.');
  }

  const matchingLineItems = getMatchingLineItems(purchase, productId);
  if (!matchingLineItems.length) {
    throw new HttpsError('failed-precondition', 'Google Play returned a different product.');
  }

  const subscriptionState =
    typeof purchase.subscriptionState === 'string'
      ? purchase.subscriptionState
      : 'SUBSCRIPTION_STATE_UNSPECIFIED';
  const expiresAtMillis = getMaxExpiryMillis(matchingLineItems);

  return {
    productId,
    subscriptionState,
    latestOrderId: typeof purchase.latestOrderId === 'string' ? purchase.latestOrderId : null,
    linkedPurchaseTokenHash:
      typeof purchase.linkedPurchaseToken === 'string'
        ? hashValue(purchase.linkedPurchaseToken)
        : null,
    expiresAtMillis,
    isEntitling: isGooglePurchaseEntitling({ subscriptionState, expiresAtMillis }, now),
    lineItems: toStoredLineItems(matchingLineItems),
  };
}

async function verifyGooglePlayPurchase({ packageName, productId, purchaseToken }) {
  const client = await getGoogleAuthClient();
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
    packageName,
  )}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;

  try {
    const response = await client.request({ url, method: 'GET' });
    return normalizeGooglePurchase(response.data, productId);
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }

    console.error('[verifyGooglePlayPurchase] Verification failed', {
      packageName,
      productId,
      code: error?.code,
      status: error?.response?.status,
    });
    throw new HttpsError('failed-precondition', 'Google Play subscription verification failed.');
  }
}

function buildStoredEntitlement(uid, entitlement) {
  return {
    uid,
    status: entitlement.status,
    source: entitlement.source,
    productId: entitlement.productId || null,
    purchaseTokenHash: entitlement.purchaseTokenHash || null,
    expiresAtMillis: Number.isFinite(entitlement.expiresAtMillis)
      ? entitlement.expiresAtMillis
      : null,
    expiresAt: Number.isFinite(entitlement.expiresAtMillis)
      ? timestampFromMillis(entitlement.expiresAtMillis)
      : null,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

function toCallableEntitlement(entitlement) {
  return {
    status: entitlement.status,
    source: entitlement.source,
    productId: entitlement.productId || null,
    purchaseTokenHash: entitlement.purchaseTokenHash || null,
    expiresAtMillis: Number.isFinite(entitlement.expiresAtMillis)
      ? entitlement.expiresAtMillis
      : null,
    expiresAt: isoFromMillis(entitlement.expiresAtMillis),
  };
}

async function writeUserEntitlement(uid, entitlement) {
  await db
    .collection(USER_ENTITLEMENTS_COLLECTION)
    .doc(uid)
    .set(buildStoredEntitlement(uid, entitlement));

  return toCallableEntitlement(entitlement);
}

function isTesterAccessActive(data, now = Date.now()) {
  if (!data || data.enabled === false) {
    return false;
  }

  const expiresAtMillis = parseTimeMillis(data.expiresAtMillis ?? data.expiresAt);
  return !Number.isFinite(expiresAtMillis) || expiresAtMillis > now;
}

function entitlementFromTesterAccess(data) {
  return {
    status: ENTITLEMENT_STATUS.TESTER,
    source: ENTITLEMENT_SOURCE.MANUAL_TESTER,
    productId: null,
    purchaseTokenHash: null,
    expiresAtMillis: parseTimeMillis(data.expiresAtMillis ?? data.expiresAt),
  };
}

function entitlementFromGoogleSubscription(doc, now = Date.now()) {
  const data = doc.data();
  const expiresAtMillis = parseTimeMillis(data.expiresAtMillis ?? data.expiresAt);
  const subscriptionState =
    typeof data.subscriptionState === 'string'
      ? data.subscriptionState
      : 'SUBSCRIPTION_STATE_UNSPECIFIED';

  if (!isGooglePurchaseEntitling({ subscriptionState, expiresAtMillis }, now)) {
    return null;
  }

  return {
    status: ENTITLEMENT_STATUS.PREMIUM,
    source: ENTITLEMENT_SOURCE.GOOGLE_PLAY,
    productId: data.productId || null,
    purchaseTokenHash: data.purchaseTokenHash || doc.id,
    expiresAtMillis,
  };
}

async function recomputeUserEntitlement(uid, now = Date.now()) {
  const testerSnapshot = await db.collection(TESTER_ACCESS_COLLECTION).doc(uid).get();
  if (testerSnapshot.exists && isTesterAccessActive(testerSnapshot.data(), now)) {
    return writeUserEntitlement(uid, entitlementFromTesterAccess(testerSnapshot.data()));
  }

  const subscriptionSnapshot = await db
    .collection(GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION)
    .where('uid', '==', uid)
    .get();
  const googleEntitlements = subscriptionSnapshot.docs
    .map((doc) => entitlementFromGoogleSubscription(doc, now))
    .filter(Boolean)
    .sort((left, right) => (right.expiresAtMillis || 0) - (left.expiresAtMillis || 0));

  if (googleEntitlements.length) {
    return writeUserEntitlement(uid, googleEntitlements[0]);
  }

  return writeUserEntitlement(uid, {
    status: ENTITLEMENT_STATUS.FREE,
    source: ENTITLEMENT_SOURCE.NONE,
    productId: null,
    purchaseTokenHash: null,
    expiresAtMillis: null,
  });
}

async function upsertGooglePlaySubscription({
  uid,
  packageName,
  purchaseToken,
  purchase,
  allowUnlinked = false,
}) {
  if (!uid && !allowUnlinked) {
    throw new HttpsError('invalid-argument', 'A user ID is required.');
  }

  const purchaseTokenHash = hashValue(purchaseToken);
  const subscriptionRef = db
    .collection(GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION)
    .doc(purchaseTokenHash);
  const existingSnapshot = await subscriptionRef.get();
  const existing = existingSnapshot.exists ? existingSnapshot.data() : {};
  const existingUid = typeof existing.uid === 'string' && existing.uid ? existing.uid : null;

  if (existingUid && uid && existingUid !== uid) {
    throw new HttpsError('permission-denied', 'This purchase token is linked to another user.');
  }

  const ownerUid = uid || existingUid || null;
  const normalizedPurchase = purchase;

  await subscriptionRef.set(
    {
      uid: ownerUid,
      source: ENTITLEMENT_SOURCE.GOOGLE_PLAY,
      packageName,
      productId: normalizedPurchase.productId,
      purchaseToken,
      purchaseTokenHash,
      subscriptionState: normalizedPurchase.subscriptionState,
      latestOrderId: normalizedPurchase.latestOrderId,
      linkedPurchaseTokenHash: normalizedPurchase.linkedPurchaseTokenHash,
      lineItems: normalizedPurchase.lineItems,
      expiresAtMillis: normalizedPurchase.expiresAtMillis,
      expiresAt: timestampFromMillis(normalizedPurchase.expiresAtMillis),
      isEntitling: normalizedPurchase.isEntitling,
      lastVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { uid: ownerUid, purchaseTokenHash, subscription: normalizedPurchase };
}

function parseRtdnEvent(event) {
  const message = event?.data?.message || event?.message || {};

  if (message.json && typeof message.json === 'object') {
    return message.json;
  }

  if (typeof message.data === 'string' && message.data) {
    return JSON.parse(Buffer.from(message.data, 'base64').toString('utf8'));
  }

  return null;
}

function normalizeEmail(email) {
  if (typeof email !== 'string' || !email.includes('@')) {
    throw new HttpsError('invalid-argument', 'A valid email is required.');
  }

  return email.trim().toLowerCase();
}

function normalizeFeedbackMessage(message) {
  if (typeof message !== 'string') {
    throw new HttpsError('invalid-argument', 'Feedback message is required.');
  }

  const trimmed = message.trim();
  if (!trimmed) {
    throw new HttpsError('invalid-argument', 'Feedback message is required.');
  }
  if (trimmed.length > FEEDBACK_MAX_LENGTH) {
    throw new HttpsError(
      'invalid-argument',
      `Feedback message must be ${FEEDBACK_MAX_LENGTH} characters or fewer.`,
    );
  }

  return trimmed;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildFeedbackHtml(message) {
  return `<p>${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>`;
}

function getAttemptDecision(failures, now) {
  const failCount15m = failures.filter((failure) => now - failure.at <= FIFTEEN_MINUTES_MS).length;
  const failCount1h = failures.filter((failure) => now - failure.at <= ONE_HOUR_MS).length;
  const lockedUntil =
    failCount1h >= 10
      ? new Date(Math.max(...failures.slice(-10).map((failure) => failure.at)) + ONE_HOUR_MS)
      : null;

  return {
    allowed: !lockedUntil && failCount15m < 5,
    failCount15m,
    failCount1h,
    verifyRequired: !lockedUntil && failCount15m >= 5,
    lockedUntil: lockedUntil ? lockedUntil.toISOString() : undefined,
  };
}

exports.recordLoginAttempt = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAppCheck(request);

  const email = normalizeEmail(request.data?.email);
  const deviceId =
    typeof request.data?.deviceId === 'string' && request.data.deviceId.trim()
      ? request.data.deviceId.trim().slice(0, 120)
      : 'unknown-device';
  const outcome = request.data?.outcome;

  if (!['precheck', 'failure', 'success'].includes(outcome)) {
    throw new HttpsError('invalid-argument', 'A valid login attempt outcome is required.');
  }

  const now = Date.now();
  const attemptRef = db
    .collection('authAttempts')
    .doc(`${hashValue(email)}_${hashValue(deviceId)}`);
  const snapshot = await attemptRef.get();
  const current = snapshot.exists ? snapshot.data() : {};
  const currentFailures = Array.isArray(current.failures) ? current.failures : [];
  const recentFailures = currentFailures
    .map((failure) => ({ at: Number(failure.at) }))
    .filter((failure) => Number.isFinite(failure.at) && now - failure.at <= ONE_DAY_MS);

  if (outcome === 'success') {
    await attemptRef.delete();
    return { allowed: true, failCount15m: 0, failCount1h: 0 };
  }

  if (outcome === 'failure') {
    recentFailures.push({ at: now });
    await attemptRef.set(
      {
        emailHash: hashValue(email),
        deviceHash: hashValue(deviceId),
        failures: recentFailures,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        expiresAt: admin.firestore.Timestamp.fromMillis(now + ONE_DAY_MS),
      },
      { merge: true },
    );
  }

  return getAttemptDecision(recentFailures, now);
});

exports.submitFeedback = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAppCheck(request);

  const message = normalizeFeedbackMessage(request.data?.message);

  await db.collection(FEEDBACK_MAIL_COLLECTION).add({
    to: [feedbackRecipientEmail.value()],
    message: {
      subject: FEEDBACK_EMAIL_SUBJECT,
      text: message,
      html: buildFeedbackHtml(message),
    },
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + THIRTY_DAYS_MS),
  });

  return { ok: true };
});

exports.recordSessionHeartbeat = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    requireAuth(request);
    requireAppCheck(request);

    const sessionId =
      typeof request.data?.sessionId === 'string' && request.data.sessionId.trim()
        ? request.data.sessionId.trim().slice(0, 160)
        : null;

    if (!sessionId) {
      throw new HttpsError('invalid-argument', 'sessionId is required.');
    }

    const deviceName =
      typeof request.data?.deviceName === 'string' && request.data.deviceName.trim()
        ? request.data.deviceName.trim().slice(0, 120)
        : 'Unknown device';

    await db
      .collection('users')
      .doc(request.auth.uid)
      .collection('sessions')
      .doc(hashValue(sessionId))
      .set(
        {
          deviceName,
          lastSeenAt: admin.firestore.FieldValue.serverTimestamp(),
          appCheckVerdict: 'present',
        },
        { merge: true },
      );

    return { ok: true };
  },
);

exports.signOutAllDevices = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAuth(request);
  requireAppCheck(request);

  await admin.auth().revokeRefreshTokens(request.auth.uid);
  await db.collection('users').doc(request.auth.uid).collection('securityEvents').add({
    type: 'SIGN_OUT_ALL_DEVICES',
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true };
});

exports.verifyGooglePlaySubscription = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    requireAuth(request);
    requireAppCheck(request);

    const uid = request.auth.uid;
    const packageName = normalizePackageName(request.data?.packageName);
    const productId = normalizeProductId(request.data?.productId);
    const purchaseToken = normalizePurchaseToken(request.data?.purchaseToken);
    const purchase = await verifyGooglePlayPurchase({ packageName, productId, purchaseToken });

    await upsertGooglePlaySubscription({
      uid,
      packageName,
      purchaseToken,
      purchase,
    });

    return recomputeUserEntitlement(uid);
  },
);

exports.syncUserEntitlement = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAuth(request);
  requireAppCheck(request);

  return recomputeUserEntitlement(request.auth.uid);
});

exports.adminSetTesterAccess = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    requireAuth(request);
    requireAppCheck(request);
    requireAdmin(request);

    const uid = normalizeUid(request.data?.uid);
    const enabled = request.data?.enabled === true;

    if (enabled) {
      const expiresAtMillis = normalizeTesterExpiry(
        request.data?.expiresAtMillis ?? request.data?.expiresAt,
      );

      await db
        .collection(TESTER_ACCESS_COLLECTION)
        .doc(uid)
        .set(
          {
            uid,
            enabled: true,
            source: ENTITLEMENT_SOURCE.MANUAL_TESTER,
            grantedBy: request.auth.uid,
            expiresAtMillis,
            expiresAt: timestampFromMillis(expiresAtMillis),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
    } else {
      await db.collection(TESTER_ACCESS_COLLECTION).doc(uid).delete();
    }

    return recomputeUserEntitlement(uid);
  },
);

exports.handleGooglePlayRtdn = onMessagePublished(
  { region: REGION, topic: GOOGLE_PLAY_RTDN_TOPIC },
  async (event) => {
    const payload = parseRtdnEvent(event);
    const notification = payload?.subscriptionNotification;

    if (!payload || !notification) {
      console.warn('[handleGooglePlayRtdn] Ignoring payload without a subscription notification');
      return { ok: false };
    }

    let packageName;
    let productId;
    let purchaseToken;
    try {
      packageName = normalizePackageName(payload.packageName);
      productId = normalizeProductId(notification.subscriptionId);
      purchaseToken = normalizePurchaseToken(notification.purchaseToken);
    } catch (error) {
      console.warn('[handleGooglePlayRtdn] Ignoring invalid subscription notification', {
        code: error?.code,
      });
      return { ok: false };
    }

    const purchase = await verifyGooglePlayPurchase({ packageName, productId, purchaseToken });
    const existingSnapshot = await db
      .collection(GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION)
      .doc(hashValue(purchaseToken))
      .get();
    const existingUid = existingSnapshot.exists ? existingSnapshot.data()?.uid : null;
    const { uid } = await upsertGooglePlaySubscription({
      uid: existingUid || null,
      packageName,
      purchaseToken,
      purchase,
      allowUnlinked: true,
    });

    if (uid) {
      await recomputeUserEntitlement(uid);
    }

    return { ok: true };
  },
);

exports.scheduledSubscriptionRecheck = onSchedule(
  { region: REGION, schedule: 'every 24 hours' },
  async () => {
    const cutoff = Date.now() - SIXTY_DAYS_MS;
    const snapshot = await db
      .collection(GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION)
      .where('expiresAtMillis', '>=', cutoff)
      .limit(500)
      .get();

    const touchedUids = new Set();

    for (const doc of snapshot.docs) {
      const data = doc.data();

      if (
        typeof data.purchaseToken !== 'string' ||
        typeof data.packageName !== 'string' ||
        typeof data.productId !== 'string' ||
        !ALLOWED_ANDROID_SUBSCRIPTION_PRODUCTS.has(data.productId)
      ) {
        continue;
      }

      try {
        const purchaseToken = normalizePurchaseToken(data.purchaseToken);
        const packageName = normalizePackageName(data.packageName);
        const productId = normalizeProductId(data.productId);
        const purchase = await verifyGooglePlayPurchase({ packageName, productId, purchaseToken });

        const { uid } = await upsertGooglePlaySubscription({
          uid: typeof data.uid === 'string' && data.uid ? data.uid : null,
          packageName,
          purchaseToken,
          purchase,
          allowUnlinked: true,
        });

        if (uid) {
          touchedUids.add(uid);
        }
      } catch (error) {
        console.error('[scheduledSubscriptionRecheck] Failed to recheck subscription', {
          purchaseTokenHash: doc.id,
          code: error?.code,
        });
      }
    }

    await Promise.all(Array.from(touchedUids).map((uid) => recomputeUserEntitlement(uid)));
    return { checked: snapshot.docs.length, usersUpdated: touchedUids.size };
  },
);

exports.deleteExpiredUnverifiedAccounts = onSchedule(
  { region: REGION, schedule: 'every 24 hours' },
  async () => {
    let nextPageToken;
    const cutoff = Date.now() - UNVERIFIED_ACCOUNT_MAX_AGE_MS;

    do {
      const page = await admin.auth().listUsers(1000, nextPageToken);
      const expiredUnverifiedUsers = page.users.filter((user) => {
        if (user.emailVerified) {
          return false;
        }

        const createdAt = new Date(user.metadata.creationTime).getTime();
        return Number.isFinite(createdAt) && createdAt < cutoff;
      });

      await Promise.all(expiredUnverifiedUsers.map((user) => admin.auth().deleteUser(user.uid)));
      nextPageToken = page.pageToken;
    } while (nextPageToken);
  },
);

exports.carryForwardMissingDailyWeights = onSchedule(
  {
    region: REGION,
    schedule: '0 23 * * *',
    timeZone: DEFAULT_TIME_ZONE,
  },
  async () => {
    const result = await carryForwardMissingWeightsForAllUsers({
      db,
      firestore: admin.firestore,
      timeZone: DEFAULT_TIME_ZONE,
    });

    console.info('[carryForwardMissingDailyWeights] Completed', result);
  },
);
