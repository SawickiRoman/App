const crypto = require('node:crypto');
const { GoogleAuth } = require('google-auth-library');
const { onCall } = require('firebase-functions/v2/https');
const { onMessagePublished } = require('firebase-functions/v2/pubsub');
const { onSchedule } = require('firebase-functions/v2/scheduler');

const ANDROID_PACKAGE_NAME = 'com.gofit.app';
const ANDROID_PUBLISHER_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const GOOGLE_PLAY_RTDN_TOPIC = 'google-play-rtdn';
const GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION = 'googlePlaySubscriptions';
const TESTER_ACCESS_COLLECTION = 'testerAccess';
const USER_ENTITLEMENTS_COLLECTION = 'userEntitlements';
const ALLOWED_ANDROID_SUBSCRIPTION_PRODUCTS = new Set(['premium_monthly', 'premium_yearly']);
const PURCHASE_TOKEN_PATTERN = /^[A-Za-z0-9._:-]{20,4096}$/;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SIXTY_DAYS_MS = 60 * ONE_DAY_MS;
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

function createSubscriptionEntitlementFunctions({ admin, db, HttpsError, region }) {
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

  function requireAdmin(request) {
    if (request.auth?.token?.admin !== true) {
      throw new HttpsError('permission-denied', 'Admin privileges are required.');
    }
  }

  function hashValue(value) {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  function accountIdForUid(uid) {
    return hashValue(uid);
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
    if (typeof uid !== 'string' || !uid.trim() || uid.length > 128 || uid.includes('/')) {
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
    return Number.isFinite(milliseconds)
      ? admin.firestore.Timestamp.fromMillis(milliseconds)
      : null;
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
    if (!Number.isFinite(expiresAtMillis) || expiresAtMillis <= now) {
      return false;
    }

    return (
      GOOGLE_PLAY_PREMIUM_STATES.has(subscriptionState) ||
      GOOGLE_PLAY_CANCELED_STATES.has(subscriptionState)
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

  function assertPurchaseBoundToUid(purchase, uid) {
    const expectedAccountId = accountIdForUid(uid);
    const actualAccountId =
      purchase?.externalAccountIdentifiers?.obfuscatedExternalAccountId || null;

    if (actualAccountId !== expectedAccountId) {
      throw new HttpsError('permission-denied', 'Google Play purchase is not bound to this user.');
    }

    return expectedAccountId;
  }

  function normalizeGooglePurchase(purchase, productId, uid, now = Date.now()) {
    if (purchase?.packageName && purchase.packageName !== ANDROID_PACKAGE_NAME) {
      throw new HttpsError('failed-precondition', 'Google Play returned a different package.');
    }

    const matchingLineItems = getMatchingLineItems(purchase, productId);
    if (!matchingLineItems.length) {
      throw new HttpsError('failed-precondition', 'Google Play returned a different product.');
    }

    const boundAccountId = uid ? assertPurchaseBoundToUid(purchase, uid) : null;
    const subscriptionState =
      typeof purchase.subscriptionState === 'string'
        ? purchase.subscriptionState
        : 'SUBSCRIPTION_STATE_UNSPECIFIED';
    const expiresAtMillis = getMaxExpiryMillis(matchingLineItems);

    return {
      productId,
      boundAccountId,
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

  async function verifyGooglePlayPurchase({ packageName, productId, purchaseToken, uid = null }) {
    const client = await getGoogleAuthClient();
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
      packageName,
    )}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;

    try {
      const response = await client.request({ url, method: 'GET' });
      return normalizeGooglePurchase(response.data, productId, uid);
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

    return db.runTransaction(async (transaction) => {
      const existingSnapshot = await transaction.get(subscriptionRef);
      const existing = existingSnapshot.exists ? existingSnapshot.data() : {};
      const existingUid = typeof existing.uid === 'string' && existing.uid ? existing.uid : null;

      if (existingUid && uid && existingUid !== uid) {
        throw new HttpsError('permission-denied', 'This purchase token is linked to another user.');
      }

      const ownerUid = uid || existingUid || null;
      const normalizedPurchase = purchase;

      // The raw purchase token is sensitive and is stored only in this backend-only collection.
      // Firestore rules deny all client reads/writes for googlePlaySubscriptions; scheduled
      // rechecks need the original token because Google Play cannot be queried by token hash.
      transaction.set(
        subscriptionRef,
        {
          uid: ownerUid,
          source: ENTITLEMENT_SOURCE.GOOGLE_PLAY,
          packageName,
          productId: normalizedPurchase.productId,
          purchaseToken,
          purchaseTokenHash,
          boundAccountId: normalizedPurchase.boundAccountId || existing.boundAccountId || null,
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
    });
  }

  function parseRtdnEvent(event) {
    const message = event?.data?.message || event?.message || {};

    try {
      if (message.json && typeof message.json === 'object') {
        return message.json;
      }

      if (typeof message.data === 'string' && message.data) {
        return JSON.parse(Buffer.from(message.data, 'base64').toString('utf8'));
      }
    } catch (error) {
      console.warn('[handleGooglePlayRtdn] Ignoring malformed Pub/Sub payload', {
        message: error?.message,
      });
    }

    return null;
  }

  async function verifyStoredSubscriptionDoc(doc) {
    const data = doc.data();

    if (
      typeof data.purchaseToken !== 'string' ||
      typeof data.packageName !== 'string' ||
      typeof data.productId !== 'string' ||
      !ALLOWED_ANDROID_SUBSCRIPTION_PRODUCTS.has(data.productId)
    ) {
      return null;
    }

    const uid = typeof data.uid === 'string' && data.uid ? data.uid : null;
    const purchaseToken = normalizePurchaseToken(data.purchaseToken);
    const packageName = normalizePackageName(data.packageName);
    const productId = normalizeProductId(data.productId);
    const purchase = await verifyGooglePlayPurchase({ packageName, productId, purchaseToken, uid });

    return upsertGooglePlaySubscription({
      uid,
      packageName,
      purchaseToken,
      purchase,
      allowUnlinked: true,
    });
  }

  async function getStoredSubscriptionUidByTokenHash(purchaseTokenHash) {
    if (!purchaseTokenHash) {
      return null;
    }

    const snapshot = await db
      .collection(GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION)
      .doc(purchaseTokenHash)
      .get();
    const uid = snapshot.exists ? snapshot.data()?.uid : null;

    return typeof uid === 'string' && uid ? uid : null;
  }

  const verifyGooglePlaySubscription = onCall(
    { region, enforceAppCheck: true },
    async (request) => {
      requireAuth(request);
      requireAppCheck(request);

      const uid = request.auth.uid;
      const packageName = normalizePackageName(request.data?.packageName);
      const productId = normalizeProductId(request.data?.productId);
      const purchaseToken = normalizePurchaseToken(request.data?.purchaseToken);
      const purchase = await verifyGooglePlayPurchase({
        packageName,
        productId,
        purchaseToken,
        uid,
      });

      await upsertGooglePlaySubscription({
        uid,
        packageName,
        purchaseToken,
        purchase,
      });

      return recomputeUserEntitlement(uid);
    },
  );

  const syncUserEntitlement = onCall({ region, enforceAppCheck: true }, async (request) => {
    requireAuth(request);
    requireAppCheck(request);

    return recomputeUserEntitlement(request.auth.uid);
  });

  const adminSetTesterAccess = onCall({ region, enforceAppCheck: true }, async (request) => {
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
  });

  const handleGooglePlayRtdn = onMessagePublished(
    { region, topic: GOOGLE_PLAY_RTDN_TOPIC },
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

      const purchaseTokenHash = hashValue(purchaseToken);
      const existingUid = await getStoredSubscriptionUidByTokenHash(purchaseTokenHash);
      let ownerUid = existingUid;
      let purchase = await verifyGooglePlayPurchase({
        packageName,
        productId,
        purchaseToken,
        uid: ownerUid,
      });

      if (!ownerUid && purchase.linkedPurchaseTokenHash) {
        ownerUid = await getStoredSubscriptionUidByTokenHash(purchase.linkedPurchaseTokenHash);

        if (ownerUid) {
          purchase = await verifyGooglePlayPurchase({
            packageName,
            productId,
            purchaseToken,
            uid: ownerUid,
          });
        }
      }

      const { uid } = await upsertGooglePlaySubscription({
        uid: ownerUid,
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

  const scheduledSubscriptionRecheck = onSchedule(
    { region, schedule: 'every 24 hours' },
    async () => {
      const cutoff = Date.now() - SIXTY_DAYS_MS;
      const snapshot = await db
        .collection(GOOGLE_PLAY_SUBSCRIPTIONS_COLLECTION)
        .where('expiresAtMillis', '>=', cutoff)
        .get();

      const touchedUids = new Set();
      let checked = 0;

      for (const doc of snapshot.docs) {
        try {
          const result = await verifyStoredSubscriptionDoc(doc);

          if (result) {
            checked += 1;
          }
          if (result?.uid) {
            touchedUids.add(result.uid);
          }
        } catch (error) {
          console.error('[scheduledSubscriptionRecheck] Failed to recheck subscription', {
            purchaseTokenHash: doc.id,
            code: error?.code,
          });
        }
      }

      await Promise.all(Array.from(touchedUids).map((uid) => recomputeUserEntitlement(uid)));
      return { checked, usersUpdated: touchedUids.size };
    },
  );

  return {
    verifyGooglePlaySubscription,
    syncUserEntitlement,
    adminSetTesterAccess,
    handleGooglePlayRtdn,
    scheduledSubscriptionRecheck,
  };
}

module.exports = {
  createSubscriptionEntitlementFunctions,
};
