const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

test('getWeather allows authenticated app requests without App Check', async () => {
  const originalLoad = Module._load;
  const originalFetch = global.fetch;

  Module._load = function loadMock(request, parent, isMain) {
    if (request === 'firebase-admin') {
      return {
        initializeApp() {},
        firestore() {
          return {};
        },
      };
    }

    if (request === 'firebase-functions/v2/https') {
      return {
        HttpsError: class HttpsError extends Error {
          constructor(code, message) {
            super(message);
            this.code = code;
          }
        },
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
          return { value: () => 'contact@gofit.app' };
        },
        defineSecret() {
          return { value: () => 'secret-key' };
        },
      };
    }

    return originalLoad.call(this, request, parent, isMain);
  };

  global.fetch = async (url) => {
    assert.match(String(url), /lat=52\.2297/);
    assert.match(String(url), /lon=21\.0122/);

    return {
      ok: true,
      async json() {
        return { main: { temp: 21.8 }, name: 'Warsaw' };
      },
    };
  };

  try {
    delete require.cache[require.resolve('../index')];
    const functions = require('../index');

    assert.equal(functions.getWeather.options.enforceAppCheck, false);
    await assert.doesNotReject(async () => {
      const result = await functions.getWeather.handler({
        auth: { uid: 'uid-1' },
        data: { lat: 52.2297, lon: 21.0122 },
      });

      assert.deepEqual(result, {
        tempC: 21.8,
        isHot: false,
        locationName: 'Warsaw',
      });
    });
  } finally {
    Module._load = originalLoad;
    global.fetch = originalFetch;
    delete require.cache[require.resolve('../index')];
  }
});
