// Stub Expo 54 winter runtime globals to prevent Jest 30 dynamic-import
// restrictions from crashing during lazy getter evaluation.

if (typeof globalThis.structuredClone === 'undefined') {
  globalThis.structuredClone = (obj) => JSON.parse(JSON.stringify(obj));
}

Object.defineProperty(globalThis, '__ExpoImportMetaRegistry', {
  get: () => ({ url: '' }),
  configurable: true,
});

// GlitchTip's supported React Native transport uses the Sentry-compatible SDK.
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

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-notifications', () => ({
  AndroidImportance: {
    DEFAULT: 'default',
  },
  IosAuthorizationStatus: {
    PROVISIONAL: 'provisional',
  },
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
    DATE: 'date',
    WEEKLY: 'weekly',
  },
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  cancelScheduledNotificationAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
  getLastNotificationResponse: jest.fn(() => null),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
}));

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    logIn: jest.fn(),
    logOut: jest.fn(),
    getOfferings: jest.fn(),
    getCustomerInfo: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
  },
  PACKAGE_TYPE: { ANNUAL: 'ANNUAL', MONTHLY: 'MONTHLY' },
  PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: '1' },
}));

const { NativeModules } = require('react-native');
NativeModules.GoFitReminderReliability = {
  canScheduleExactAlarms: jest.fn(async () => true),
  openExactAlarmSettings: jest.fn(async () => undefined),
  isBatteryOptimizationEnabled: jest.fn(async () => false),
  openAppBatterySettings: jest.fn(async () => undefined),
};

NativeModules.GoFitSpeechRecognition = {
  isRecognitionAvailable: jest.fn(async () => true),
  isOnDeviceRecognitionAvailable: jest.fn(async () => true),
  checkRecognitionSupport: jest.fn(async () => ({
    available: true,
    onDevice: true,
    languageStatus: 'installed',
  })),
  requestModelDownload: jest.fn(async () => false),
  openSpeechSettings: jest.fn(async () => undefined),
  startListening: jest.fn(async () => ({ onDevice: true })),
  stopListening: jest.fn(async () => undefined),
  cancelListening: jest.fn(async () => undefined),
  addListener: jest.fn(),
  removeListeners: jest.fn(),
};

jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({ name: '[DEFAULT]' })),
}));

jest.mock('@react-native-firebase/app-check', () => {
  const provider = {
    configure: jest.fn(),
    getToken: jest.fn(async () => ({
      token: 'jest-app-check-token',
      expireTimeMillis: Date.now() + 60 * 60 * 1000,
    })),
  };

  return {
    ReactNativeFirebaseAppCheckProvider: jest.fn(() => provider),
    initializeAppCheck: jest.fn(async () => ({ name: '[DEFAULT]' })),
    getToken: jest.fn(async () => ({ token: 'jest-app-check-token' })),
  };
});

jest.mock('victory-native', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    CartesianChart: ({ children }) =>
      React.createElement(
        View,
        null,
        typeof children === 'function'
          ? children({
              points: { value: [] },
              chartBounds: { left: 0, right: 100, top: 0, bottom: 100 },
            })
          : children,
      ),
    Line: () => React.createElement(View, null),
    Scatter: () => React.createElement(View, null),
    Bar: () => React.createElement(View, null),
  };
});

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');

  const PathBuilder = {
    Make: () => ({
      addRRect: jest.fn(),
      detach: jest.fn(() => ({})),
    }),
  };

  return {
    LinearGradient: ({ children }) => React.createElement(View, null, children),
    Path: ({ children }) => React.createElement(View, null, children),
    Skia: { PathBuilder },
    vec: (x, y) => ({ x, y }),
  };
});
