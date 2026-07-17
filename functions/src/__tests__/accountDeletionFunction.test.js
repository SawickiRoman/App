const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

test('deleteAccount requires auth and App Check and forwards only the authenticated UID', async () => {
  const originalLoad = Module._load;
  const deleteCalls = [];
  const db = { id: 'firestore' };
  const adminAuth = { id: 'auth' };

  class HttpsError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  Module._load = function loadMock(request, parent, isMain) {
    if (request === 'firebase-admin') {
      function firestore() {
        return db;
      }
      firestore.FieldValue = {
        serverTimestamp() {
          return 'SERVER_TIMESTAMP';
        },
      };
      firestore.Timestamp = {
        fromMillis(milliseconds) {
          return `TIMESTAMP_${milliseconds}`;
        },
      };

      return {
        auth: () => adminAuth,
        initializeApp() {},
        firestore,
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

    if (request === 'firebase-functions/params') {
      return {
        defineString() {
          return { value: () => 'support@example.com' };
        },
      };
    }

    if (request === './accountDeletion') {
      return {
        async deleteAccountData(input) {
          deleteCalls.push(input);
        },
      };
    }

    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    delete require.cache[require.resolve('../index')];
    const functions = require('../index');

    assert.equal(functions.deleteAccount.options.enforceAppCheck, true);
    assert.equal(functions.deleteAccount.options.timeoutSeconds, 540);
    await assert.rejects(() => functions.deleteAccount.handler({}), { code: 'unauthenticated' });
    await assert.rejects(() => functions.deleteAccount.handler({ auth: { uid: 'user-1' } }), {
      code: 'failed-precondition',
    });

    const result = await functions.deleteAccount.handler({
      app: {},
      auth: { uid: 'user-1' },
      data: { uid: 'attacker-selected-user' },
    });

    assert.deepEqual(result, { ok: true });
    assert.deepEqual(deleteCalls, [{ auth: adminAuth, db, uid: 'user-1' }]);
  } finally {
    Module._load = originalLoad;
    delete require.cache[require.resolve('../index')];
  }
});
