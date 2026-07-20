const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Module = require('node:module');
const test = require('node:test');

function createFirestoreMock() {
  const store = new Map();
  const transactionWrites = [];

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function makeDocSnapshot(id, data) {
    return {
      id,
      exists: data !== undefined,
      data: () => clone(data),
    };
  }

  function makeDocRef(name, id) {
    const path = `${name}/${id}`;
    return {
      id,
      path,
      async get() {
        return makeDocSnapshot(id, store.get(path));
      },
      async set(data, options = {}) {
        const current = options.merge ? store.get(path) || {} : {};
        store.set(path, { ...current, ...clone(data) });
      },
      async delete() {
        store.delete(path);
      },
    };
  }

  function queryDocs(name, filters, limitCount) {
    let docs = Array.from(store.entries())
      .filter(([path, data]) => {
        if (!path.startsWith(`${name}/`)) {
          return false;
        }

        return filters.every(({ field, operator, value }) => {
          if (operator === '==') {
            return data[field] === value;
          }
          if (operator === '>=') {
            return data[field] >= value;
          }
          throw new Error(`Unsupported mock operator: ${operator}`);
        });
      })
      .map(([path, data]) => {
        const id = path.slice(name.length + 1);
        return {
          id,
          data: () => clone(data),
          ref: makeDocRef(name, id),
        };
      })
      .sort((left, right) => left.id.localeCompare(right.id));

    if (limitCount !== undefined) {
      docs = docs.slice(0, limitCount);
    }

    return { docs, empty: docs.length === 0 };
  }

  function makeQuery(name, filters = []) {
    return {
      _limit: undefined,
      where(field, operator, value) {
        return makeQuery(name, [...filters, { field, operator, value }]);
      },
      limit(count) {
        this._limit = count;
        return this;
      },
      async get() {
        return queryDocs(name, filters, this._limit);
      },
    };
  }

  function collection(name) {
    return {
      doc(id) {
        return makeDocRef(name, id);
      },
      where(field, operator, value) {
        return makeQuery(name, [{ field, operator, value }]);
      },
      async get() {
        return queryDocs(name, []);
      },
    };
  }

  return {
    store,
    transactionWrites,
    db: {
      collection,
      async runTransaction(callback) {
        return callback({
          get(ref) {
            return ref.get();
          },
          set(ref, data, options = {}) {
            transactionWrites.push({ type: 'set', path: ref.path });
            return ref.set(data, options);
          },
          delete(ref) {
            transactionWrites.push({ type: 'delete', path: ref.path });
            return ref.delete();
          },
        });
      },
    },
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
                const response =
                  typeof googleResponses === 'function'
                    ? googleResponses(requestOptions)
                    : googleResponses.shift();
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

  delete require.cache[require.resolve('../subscriptionEntitlements')];
  delete require.cache[require.resolve('../index')];
  const functions = require('../index');

  return {
    functions,
    firestoreMock,
    requests,
    restore() {
      Module._load = originalLoad;
      delete require.cache[require.resolve('../subscriptionEntitlements')];
      delete require.cache[require.resolve('../index')];
    },
  };
}

function activeGooglePurchase(overrides = {}) {
  return {
    packageName: 'com.gofit.app',
    subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    latestOrderId: 'GPA.1234-5678-9012-34567',
    externalAccountIdentifiers: {
      obfuscatedExternalAccountId: accountIdForUid('user-1'),
    },
    lineItems: [
      {
        productId: 'premium_monthly',
        expiryTime: '2099-01-01T00:00:00Z',
      },
    ],
    ...overrides,
  };
}

function accountIdForUid(uid) {
  return crypto.createHash('sha256').update(uid).digest('hex');
}

function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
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
    assert.ok(
      firestoreMock.transactionWrites.some((write) =>
        write.path.startsWith('googlePlaySubscriptions/'),
      ),
    );
  } finally {
    loaded.restore();
  }
});

test('verifyGooglePlaySubscription rejects a Google purchase bound to another Firebase user', async () => {
  const loaded = loadFunctions({
    googleResponses: [
      activeGooglePurchase({
        externalAccountIdentifiers: {
          obfuscatedExternalAccountId: accountIdForUid('other-user'),
        },
      }),
    ],
  });

  try {
    await assert.rejects(
      () =>
        loaded.functions.verifyGooglePlaySubscription.handler({
          auth: { uid: 'user-1' },
          app: {},
          data: {
            packageName: 'com.gofit.app',
            productId: 'premium_monthly',
            purchaseToken: 'valid_token_bound_1234567890',
          },
        }),
      { code: 'permission-denied' },
    );
  } finally {
    loaded.restore();
  }
});

test('verifyGooglePlaySubscription rejects a token already owned by another user atomically', async () => {
  const firestoreMock = createFirestoreMock();
  const purchaseToken = 'valid_token_duplicate_1234567890';
  await firestoreMock.db
    .collection('googlePlaySubscriptions')
    .doc(tokenHash(purchaseToken))
    .set({
      uid: 'other-user',
      purchaseToken,
      purchaseTokenHash: tokenHash(purchaseToken),
    });

  const loaded = loadFunctions({
    firestoreMock,
    googleResponses: [activeGooglePurchase()],
  });

  try {
    await assert.rejects(
      () =>
        loaded.functions.verifyGooglePlaySubscription.handler({
          auth: { uid: 'user-1' },
          app: {},
          data: {
            packageName: 'com.gofit.app',
            productId: 'premium_monthly',
            purchaseToken,
          },
        }),
      { code: 'permission-denied' },
    );

    assert.equal(
      firestoreMock.store.get(`googlePlaySubscriptions/${tokenHash(purchaseToken)}`).uid,
      'other-user',
    );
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

test('adminSetTesterAccess rejects user IDs that would create nested document paths', async () => {
  const loaded = loadFunctions();
  try {
    await assert.rejects(
      () =>
        loaded.functions.adminSetTesterAccess.handler({
          auth: { uid: 'admin-1', token: { admin: true } },
          app: {},
          data: {
            uid: 'user-1/nested',
            enabled: true,
          },
        }),
      { code: 'invalid-argument' },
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

test('syncUserEntitlement treats expired ACTIVE stored Google records as free', async () => {
  const firestoreMock = createFirestoreMock();
  const loaded = loadFunctions({ firestoreMock });

  try {
    await firestoreMock.db
      .collection('googlePlaySubscriptions')
      .doc('expired-active-token-hash')
      .set({
        uid: 'user-1',
        source: 'google_play',
        productId: 'premium_monthly',
        purchaseTokenHash: 'expired-active-token-hash',
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        expiresAtMillis: 0,
        isEntitling: true,
      });

    const result = await loaded.functions.syncUserEntitlement.handler({
      auth: { uid: 'user-1' },
      app: {},
      data: {},
    });

    assert.equal(result.status, 'free');
    assert.equal(result.source, 'none');
  } finally {
    loaded.restore();
  }
});

test('handleGooglePlayRtdn ignores malformed base64 JSON without retrying or calling Google', async () => {
  const loaded = loadFunctions();
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    const result = await loaded.functions.handleGooglePlayRtdn.handler({
      data: {
        message: {
          data: Buffer.from('{bad json').toString('base64'),
        },
      },
    });

    assert.deepEqual(result, { ok: false });
    assert.equal(loaded.requests.length, 0);
    assert.equal(warnings.length, 2);
  } finally {
    console.warn = originalWarn;
    loaded.restore();
  }
});

test('handleGooglePlayRtdn links a new token to the owner of its previous linked token', async () => {
  const firestoreMock = createFirestoreMock();
  const previousToken = 'valid_previous_token_1234567890';
  const newToken = 'valid_replacement_token_1234567890';

  await firestoreMock.db
    .collection('googlePlaySubscriptions')
    .doc(tokenHash(previousToken))
    .set({
      uid: 'user-1',
      source: 'google_play',
      packageName: 'com.gofit.app',
      productId: 'premium_monthly',
      purchaseToken: previousToken,
      purchaseTokenHash: tokenHash(previousToken),
      subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED',
      expiresAtMillis: 0,
      isEntitling: false,
    });

  const loaded = loadFunctions({
    firestoreMock,
    googleResponses: () =>
      activeGooglePurchase({
        linkedPurchaseToken: previousToken,
        externalAccountIdentifiers: {
          obfuscatedExternalAccountId: accountIdForUid('user-1'),
        },
      }),
  });

  try {
    const result = await loaded.functions.handleGooglePlayRtdn.handler({
      data: {
        message: {
          json: {
            packageName: 'com.gofit.app',
            subscriptionNotification: {
              subscriptionId: 'premium_monthly',
              purchaseToken: newToken,
            },
          },
        },
      },
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(loaded.requests.length, 2);

    const newSubscription = firestoreMock.store.get(
      `googlePlaySubscriptions/${tokenHash(newToken)}`,
    );
    assert.equal(newSubscription.uid, 'user-1');
    assert.equal(newSubscription.purchaseTokenHash, tokenHash(newToken));
    assert.equal(newSubscription.linkedPurchaseTokenHash, tokenHash(previousToken));
    assert.equal(newSubscription.boundAccountId, accountIdForUid('user-1'));

    const entitlement = firestoreMock.store.get('userEntitlements/user-1');
    assert.equal(entitlement.status, 'premium');
    assert.equal(entitlement.source, 'google_play');
    assert.equal(entitlement.purchaseTokenHash, tokenHash(newToken));
  } finally {
    loaded.restore();
  }
});

test('scheduledSubscriptionRecheck processes more than the old 500 document cap', async () => {
  const firestoreMock = createFirestoreMock();

  for (let index = 0; index < 501; index += 1) {
    const uid = `user-${index}`;
    const purchaseToken = `valid_token_page_${index.toString().padStart(4, '0')}_1234567890`;
    await firestoreMock.db
      .collection('googlePlaySubscriptions')
      .doc(tokenHash(purchaseToken))
      .set({
        uid,
        source: 'google_play',
        packageName: 'com.gofit.app',
        productId: 'premium_monthly',
        purchaseToken,
        purchaseTokenHash: tokenHash(purchaseToken),
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        expiresAtMillis: Date.parse('2099-01-01T00:00:00Z'),
      });
  }

  const loaded = loadFunctions({
    firestoreMock,
    googleResponses: (requestOptions) => {
      const match = requestOptions.url.match(/valid_token_page_(\d{4})_1234567890$/);
      assert.ok(match, `Unexpected Google URL: ${requestOptions.url}`);
      const uid = `user-${Number(match[1])}`;
      return activeGooglePurchase({
        externalAccountIdentifiers: {
          obfuscatedExternalAccountId: accountIdForUid(uid),
        },
      });
    },
  });

  try {
    const result = await loaded.functions.scheduledSubscriptionRecheck.handler();

    assert.equal(result.checked, 501);
    assert.equal(loaded.requests.length, 501);
    assert.equal(result.usersUpdated, 501);
  } finally {
    loaded.restore();
  }
});
