const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

function createFirestoreMock() {
  const store = new Map();

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function collection(name) {
    return {
      doc(id) {
        const path = `${name}/${id}`;
        return {
          id,
          async get() {
            const data = store.get(path);
            return {
              id,
              exists: data !== undefined,
              data: () => clone(data),
            };
          },
          async set(data, options = {}) {
            const current = options.merge ? store.get(path) || {} : {};
            store.set(path, { ...current, ...clone(data) });
          },
          async delete() {
            store.delete(path);
          },
        };
      },
      where(field, operator, value) {
        assert.equal(operator, '==');
        const query = {
          _limit: undefined,
          limit(count) {
            this._limit = count;
            return this;
          },
          async get() {
            let docs = Array.from(store.entries())
              .filter(([path, data]) => path.startsWith(`${name}/`) && data[field] === value)
              .map(([path, data]) => ({
                id: path.slice(name.length + 1),
                data: () => clone(data),
                ref: collection(name).doc(path.slice(name.length + 1)),
              }));

            if (this._limit !== undefined) {
              docs = docs.slice(0, this._limit);
            }

            return { docs, empty: docs.length === 0 };
          },
        };
        return query;
      },
      async get() {
        const docs = Array.from(store.entries())
          .filter(([path]) => path.startsWith(`${name}/`))
          .map(([path, data]) => ({
            id: path.slice(name.length + 1),
            data: () => clone(data),
            ref: collection(name).doc(path.slice(name.length + 1)),
          }));

        return { docs, empty: docs.length === 0 };
      },
    };
  }

  return {
    store,
    db: { collection },
  };
}

function loadFunctions({ googleResponses = [], firestoreMock = createFirestoreMock() } = {}) {
  const originalLoad = Module._load;
  const requests = [];

  class HttpsError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  Module._load = function loadMock(request, parent, isMain) {
    if (request === 'firebase-admin') {
      function firestore() {
        return firestoreMock.db;
      }
      firestore.FieldValue = {
        serverTimestamp() {
          return 'SERVER_TIMESTAMP';
        },
      };
      firestore.Timestamp = {
        fromMillis(milliseconds) {
          return { __timestamp: milliseconds };
        },
      };

      return {
        initializeApp() {},
        firestore,
        auth() {
          return {
            async revokeRefreshTokens() {},
            async listUsers() {
              return { users: [] };
            },
            async deleteUser() {},
          };
        },
      };
    }

    if (request === 'firebase-functions/v2/https') {
      return {
        HttpsError,
        onCall(options, handler) {
          return { options, handler };
        },
      };
    }

    if (request === 'firebase-functions/v2/scheduler') {
      return {
        onSchedule(options, handler) {
          return { options, handler };
        },
      };
    }

    if (request === 'firebase-functions/v2/pubsub') {
      return {
        onMessagePublished(options, handler) {
          return { options, handler };
        },
      };
    }

    if (request === 'firebase-functions/params') {
      return {
        defineString() {
          return { value: () => 'contact@gofit.app' };
        },
      };
    }

    if (request === 'google-auth-library') {
      return {
        GoogleAuth: class GoogleAuth {
          constructor(options) {
            this.options = options;
          }

          async getClient() {
            return {
              request: async (requestOptions) => {
                requests.push({ authOptions: this.options, requestOptions });
                const response = googleResponses.shift();
                if (response instanceof Error) {
                  throw response;
                }
                return { data: response };
              },
            };
          }
        },
      };
    }

    return originalLoad.call(this, request, parent, isMain);
  };

  delete require.cache[require.resolve('../index')];
  const functions = require('../index');

  return {
    functions,
    firestoreMock,
    requests,
    restore() {
      Module._load = originalLoad;
      delete require.cache[require.resolve('../index')];
    },
  };
}

function activeGooglePurchase(overrides = {}) {
  return {
    packageName: 'com.gofit.app',
    subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    latestOrderId: 'GPA.1234-5678-9012-34567',
    lineItems: [
      {
        productId: 'premium_monthly',
        expiryTime: '2099-01-01T00:00:00Z',
      },
    ],
    ...overrides,
  };
}

test('verifyGooglePlaySubscription rejects unauthenticated and missing App Check requests', async () => {
  const loaded = loadFunctions();
  try {
    assert.equal(loaded.functions.verifyGooglePlaySubscription.options.region, 'europe-west3');
    assert.equal(loaded.functions.verifyGooglePlaySubscription.options.enforceAppCheck, true);

    await assert.rejects(
      () =>
        loaded.functions.verifyGooglePlaySubscription.handler({
          app: {},
          data: {
            packageName: 'com.gofit.app',
            productId: 'premium_monthly',
            purchaseToken: 'valid_token_1234567890',
          },
        }),
      { code: 'unauthenticated' },
    );

    await assert.rejects(
      () =>
        loaded.functions.verifyGooglePlaySubscription.handler({
          auth: { uid: 'user-1' },
          data: {
            packageName: 'com.gofit.app',
            productId: 'premium_monthly',
            purchaseToken: 'valid_token_1234567890',
          },
        }),
      { code: 'failed-precondition' },
    );
  } finally {
    loaded.restore();
  }
});

test('verifyGooglePlaySubscription rejects unknown products, wrong package names, and malformed tokens', async () => {
  const loaded = loadFunctions();
  try {
    const baseRequest = {
      auth: { uid: 'user-1' },
      app: {},
    };

    await assert.rejects(
      () =>
        loaded.functions.verifyGooglePlaySubscription.handler({
          ...baseRequest,
          data: {
            packageName: 'com.gofit.app',
            productId: 'premium_lifetime',
            purchaseToken: 'valid_token_1234567890',
          },
        }),
      { code: 'invalid-argument' },
    );

    await assert.rejects(
      () =>
        loaded.functions.verifyGooglePlaySubscription.handler({
          ...baseRequest,
          data: {
            packageName: 'com.fake.app',
            productId: 'premium_monthly',
            purchaseToken: 'valid_token_1234567890',
          },
        }),
      { code: 'invalid-argument' },
    );

    await assert.rejects(
      () =>
        loaded.functions.verifyGooglePlaySubscription.handler({
          ...baseRequest,
          data: {
            packageName: 'com.gofit.app',
            productId: 'premium_monthly',
            purchaseToken: 'bad token with spaces',
          },
        }),
      { code: 'invalid-argument' },
    );

    assert.equal(loaded.requests.length, 0);
  } finally {
    loaded.restore();
  }
});

test('verifyGooglePlaySubscription maps active and grace Google states to premium entitlement', async () => {
  const firestoreMock = createFirestoreMock();
  const loaded = loadFunctions({
    firestoreMock,
    googleResponses: [
      activeGooglePurchase(),
      activeGooglePurchase({ subscriptionState: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' }),
    ],
  });

  try {
    const monthlyResult = await loaded.functions.verifyGooglePlaySubscription.handler({
      auth: { uid: 'user-1' },
      app: {},
      data: {
        packageName: 'com.gofit.app',
        productId: 'premium_monthly',
        purchaseToken: 'valid_token_active_1234567890',
      },
    });

    assert.equal(monthlyResult.status, 'premium');
    assert.equal(monthlyResult.source, 'google_play');
    assert.equal(monthlyResult.productId, 'premium_monthly');

    const yearlyResult = await loaded.functions.verifyGooglePlaySubscription.handler({
      auth: { uid: 'user-1' },
      app: {},
      data: {
        packageName: 'com.gofit.app',
        productId: 'premium_monthly',
        purchaseToken: 'valid_token_grace_1234567890',
      },
    });

    assert.equal(yearlyResult.status, 'premium');
    assert.equal(yearlyResult.source, 'google_play');
    assert.equal(loaded.requests.length, 2);
    assert.match(
      loaded.requests[0].requestOptions.url,
      /androidpublisher\/v3\/applications\/com\.gofit\.app\/purchases\/subscriptionsv2\/tokens\/valid_token_active_1234567890$/,
    );

    const entitlement = firestoreMock.store.get('userEntitlements/user-1');
    assert.equal(entitlement.status, 'premium');
    assert.equal(entitlement.source, 'google_play');
  } finally {
    loaded.restore();
  }
});

test('verifyGooglePlaySubscription keeps canceled-but-not-expired subscriptions premium until expiry', async () => {
  const loaded = loadFunctions({
    googleResponses: [
      activeGooglePurchase({
        subscriptionState: 'SUBSCRIPTION_STATE_CANCELED',
        lineItems: [
          {
            productId: 'premium_yearly',
            expiryTime: '2099-01-01T00:00:00Z',
          },
        ],
      }),
    ],
  });

  try {
    const result = await loaded.functions.verifyGooglePlaySubscription.handler({
      auth: { uid: 'user-1' },
      app: {},
      data: {
        packageName: 'com.gofit.app',
        productId: 'premium_yearly',
        purchaseToken: 'valid_token_canceled_1234567890',
      },
    });

    assert.equal(result.status, 'premium');
    assert.equal(result.source, 'google_play');
    assert.equal(result.productId, 'premium_yearly');
  } finally {
    loaded.restore();
  }
});

test('adminSetTesterAccess requires an admin custom claim', async () => {
  const loaded = loadFunctions();
  try {
    assert.equal(loaded.functions.adminSetTesterAccess.options.region, 'europe-west3');
    assert.equal(loaded.functions.adminSetTesterAccess.options.enforceAppCheck, true);

    await assert.rejects(
      () =>
        loaded.functions.adminSetTesterAccess.handler({
          auth: { uid: 'admin-1', token: { admin: false } },
          app: {},
          data: {
            uid: 'user-1',
            enabled: true,
          },
        }),
      { code: 'permission-denied' },
    );
  } finally {
    loaded.restore();
  }
});

test('manual tester access overrides expired Google state when syncing entitlement', async () => {
  const firestoreMock = createFirestoreMock();
  const loaded = loadFunctions({ firestoreMock });

  try {
    await loaded.functions.adminSetTesterAccess.handler({
      auth: { uid: 'admin-1', token: { admin: true } },
      app: {},
      data: {
        uid: 'user-1',
        enabled: true,
      },
    });

    await firestoreMock.db.collection('googlePlaySubscriptions').doc('expired-token-hash').set({
      uid: 'user-1',
      source: 'google_play',
      productId: 'premium_monthly',
      subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED',
      expiresAtMillis: 0,
      isEntitling: false,
    });

    const result = await loaded.functions.syncUserEntitlement.handler({
      auth: { uid: 'user-1' },
      app: {},
      data: {},
    });

    assert.equal(result.status, 'tester');
    assert.equal(result.source, 'manual_tester');

    const entitlement = firestoreMock.store.get('userEntitlements/user-1');
    assert.equal(entitlement.status, 'tester');
    assert.equal(entitlement.source, 'manual_tester');
  } finally {
    loaded.restore();
  }
});
