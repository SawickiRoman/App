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

type NativeFirebaseApp = {
  getApp: () => unknown;
};

type NativeAppCheckInstance = unknown;

type NativeAppCheckProvider = {
  configure: (options: NativeProviderOptions) => void;
  getToken: () => Promise<AppCheckToken>;
};

type NativeAppCheckModule = {
  ReactNativeFirebaseAppCheckProvider: new () => NativeAppCheckProvider;
  initializeAppCheck: (
    app?: unknown,
    options?: {
      provider: NativeAppCheckProvider;
      isTokenAutoRefreshEnabled?: boolean;
    },
  ) => Promise<NativeAppCheckInstance>;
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

  const nativeModules = loadNativeAppCheckModules();
  if (!nativeModules) {
    return null;
  }

  const nativeProvider = new nativeModules.appCheck.ReactNativeFirebaseAppCheckProvider();
  nativeProvider.configure(buildNativeProviderOptions());

  const nativeAppCheck = nativeModules.appCheck.initializeAppCheck(nativeModules.app.getApp(), {
    provider: nativeProvider,
    isTokenAutoRefreshEnabled: true,
  });

  appCheck = initializeAppCheck(app, {
    provider: new CustomProvider({
      getToken: async () => {
        await nativeAppCheck;
        return nativeProvider.getToken();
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

function loadNativeAppCheckModules(): {
  app: NativeFirebaseApp;
  appCheck: NativeAppCheckModule;
} | null {
  if (Platform.OS === 'web') {
    return null;
  }

  try {
    return {
      app: require('@react-native-firebase/app') as NativeFirebaseApp,
      appCheck: require('@react-native-firebase/app-check') as NativeAppCheckModule,
    };
  } catch {
    return null;
  }
}
