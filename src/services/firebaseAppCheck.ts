import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  CustomProvider,
  initializeAppCheck,
  type AppCheck,
  type AppCheckToken,
} from 'firebase/app-check';
import type { FirebaseApp } from 'firebase/app';

declare const require: (moduleName: string) => unknown;

type NativeFirebaseAppModule = {
  getApp: () => unknown;
};

type NativeAppCheckTokenResult = {
  token: string;
};

type NativeAppCheckInstance = unknown;

type NativeAppCheckProvider = {
  configure: (options: NativeProviderOptions) => void;
  getToken: () => Promise<AppCheckToken>;
};

type NativeAppCheckExports = {
  ReactNativeFirebaseAppCheckProvider: new () => NativeAppCheckProvider;
  initializeAppCheck: (
    app?: unknown,
    options?: {
      provider: NativeAppCheckProvider;
      isTokenAutoRefreshEnabled?: boolean;
    },
  ) => Promise<NativeAppCheckInstance>;
  getToken: (
    appCheckInstance: NativeAppCheckInstance,
    forceRefresh?: boolean,
  ) => Promise<NativeAppCheckTokenResult>;
};

type NativeAppCheckModules = {
  getNativeApp: NativeFirebaseAppModule['getApp'];
  ReactNativeFirebaseAppCheckProvider: NativeAppCheckExports['ReactNativeFirebaseAppCheckProvider'];
  initializeNativeAppCheck: NativeAppCheckExports['initializeAppCheck'];
  getNativeAppCheckToken: NativeAppCheckExports['getToken'];
};

type NativeProviderOptions = {
  android?: {
    provider: 'debug' | 'playIntegrity';
    debugToken?: string;
  };
  apple?: {
    provider: 'debug' | 'appAttestWithDeviceCheckFallback';
    debugToken?: string;
  };
};

const extra = Constants.expoConfig?.extra ?? {};

let appCheck: AppCheck | null = null;

export function initializeFirebaseAppCheck(app: FirebaseApp): AppCheck | null {
  if (appCheck) {
    return appCheck;
  }

  const nativeAppCheckModules = loadNativeAppCheckModules();
  if (!nativeAppCheckModules) {
    return null;
  }
  const {
    getNativeApp,
    ReactNativeFirebaseAppCheckProvider,
    initializeNativeAppCheck,
    getNativeAppCheckToken,
  } = nativeAppCheckModules;

  const nativeProvider = new ReactNativeFirebaseAppCheckProvider();
  nativeProvider.configure(buildNativeProviderOptions());

  const nativeAppCheck = initializeNativeAppCheck(getNativeApp(), {
    provider: nativeProvider,
    isTokenAutoRefreshEnabled: true,
  });

  appCheck = initializeAppCheck(app, {
    provider: new CustomProvider({
      getToken: async () => {
        const tokenResult = await getNativeAppCheckToken(await nativeAppCheck, false);
        return {
          token: tokenResult.token,
          expireTimeMillis: getJwtExpirationTimeMillis(tokenResult.token),
        };
      },
    }),
    isTokenAutoRefreshEnabled: true,
  });

  return appCheck;
}

function buildNativeProviderOptions(): NativeProviderOptions {
  const debugToken = getAppCheckDebugToken();
  const debugOptions = debugToken ? { debugToken } : {};

  return {
    android: {
      provider: __DEV__ ? 'debug' : 'playIntegrity',
      ...debugOptions,
    },
    apple: {
      provider: __DEV__ ? 'debug' : 'appAttestWithDeviceCheckFallback',
      ...debugOptions,
    },
  };
}

function getAppCheckDebugToken(): string | undefined {
  const token = extra.firebaseAppCheckDebugToken;
  return typeof token === 'string' && token.length > 0 ? token : undefined;
}

function getJwtExpirationTimeMillis(token: string): number {
  const [, payload] = token.split('.');
  if (!payload) {
    throw new Error('App Check token is not a JWT.');
  }

  const claims = JSON.parse(decodeBase64Url(payload)) as { exp?: unknown };
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
    throw new Error('App Check token is missing a valid exp claim.');
  }

  return claims.exp * 1000;
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return atob(padded);
}

function loadNativeAppCheckModules(): NativeAppCheckModules | null {
  if (Platform.OS === 'web') {
    return null;
  }

  try {
    const nativeApp = require('@react-native-firebase/app') as NativeFirebaseAppModule;
    const nativeAppCheck = require('@react-native-firebase/app-check') as NativeAppCheckExports;

    return {
      getNativeApp: nativeApp.getApp,
      ReactNativeFirebaseAppCheckProvider: nativeAppCheck.ReactNativeFirebaseAppCheckProvider,
      initializeNativeAppCheck: nativeAppCheck.initializeAppCheck,
      getNativeAppCheckToken: nativeAppCheck.getToken,
    };
  } catch {
    return null;
  }
}
