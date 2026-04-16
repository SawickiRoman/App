// Stub Expo 54 winter runtime globals to prevent Jest 30 dynamic-import
// restrictions from crashing during lazy getter evaluation.

if (typeof globalThis.structuredClone === 'undefined') {
  globalThis.structuredClone = (obj) => JSON.parse(JSON.stringify(obj));
}

Object.defineProperty(globalThis, '__ExpoImportMetaRegistry', {
  get: () => ({ url: '' }),
  configurable: true,
});

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  withScope: jest.fn((callback) => {
    callback({
      setContext: jest.fn(),
    });
  }),
  captureException: jest.fn(),
  ErrorBoundary: ({ children }) => children,
}));

jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
