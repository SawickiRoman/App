// Stub Expo 54 winter runtime globals to prevent Jest 30 dynamic-import
// restrictions from crashing during lazy getter evaluation.

if (typeof globalThis.structuredClone === 'undefined') {
  globalThis.structuredClone = (obj) => JSON.parse(JSON.stringify(obj));
}

Object.defineProperty(globalThis, '__ExpoImportMetaRegistry', {
  get: () => ({ url: '' }),
  configurable: true,
});
