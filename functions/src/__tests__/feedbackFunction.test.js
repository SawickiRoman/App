const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

test('submitFeedback requires App Check, validates message, and queues anonymous email', async () => {
  const originalLoad = Module._load;
  const originalNow = Date.now;
  const addedMail = [];
  class HttpsError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  Module._load = function loadMock(request, parent, isMain) {
    if (request === 'firebase-admin') {
      function firestore() {
        return {
          collection(name) {
            assert.equal(name, 'mail');
            return {
              add: async (payload) => {
                addedMail.push(payload);
                return { id: 'mail-1' };
              },
            };
          },
        };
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
        defineString(name, options) {
          assert.equal(name, 'FEEDBACK_RECIPIENT_EMAIL');
          assert.deepEqual(options, { default: 'gofit.supportemail@gmail.com' });
          return { value: () => 'gofit.supportemail@gmail.com' };
        },
        defineSecret() {
          return { value: () => 'secret-key' };
        },
      };
    }

    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    Date.now = () => 0;
    delete require.cache[require.resolve('../index')];
    const functions = require('../index');

    assert.equal(functions.submitFeedback.options.enforceAppCheck, true);
    await assert.rejects(() => functions.submitFeedback.handler({ data: { message: 'Hello' } }), {
      code: 'failed-precondition',
    });
    await assert.rejects(
      () =>
        functions.submitFeedback.handler({
          data: { message: '' },
          app: {},
        }),
      { code: 'invalid-argument' },
    );

    const result = await functions.submitFeedback.handler({
      app: {},
      data: { message: '  Please add weekly charts.  ' },
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(addedMail.length, 1);
    assert.deepEqual(addedMail[0], {
      to: ['gofit.supportemail@gmail.com'],
      message: {
        subject: 'GoFit feedback',
        text: 'Please add weekly charts.',
        html: '<p>Please add weekly charts.</p>',
      },
      createdAt: 'SERVER_TIMESTAMP',
      expiresAt: 'TIMESTAMP_2592000000',
    });
  } finally {
    Module._load = originalLoad;
    Date.now = originalNow;
    delete require.cache[require.resolve('../index')];
  }
});
