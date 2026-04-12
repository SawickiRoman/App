import { initializeApp, getApps } from 'firebase/app';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra ?? {};

const FIREBASE_REGION = 'europe-west3';

const firebaseConfig = {
  apiKey: extra.firebaseApiKey as string,
  authDomain: extra.firebaseAuthDomain as string,
  projectId: extra.firebaseProjectId as string,
  storageBucket: extra.firebaseStorageBucket as string,
  messagingSenderId: extra.firebaseMessagingSenderId as string,
  appId: extra.firebaseAppId as string,
};

// Prevent re-initialization in hot-reload environments
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

const reactNativeAuth = require('@firebase/auth/dist/rn/index.js') as {
  initializeAuth: (
    appInstance: typeof app,
    deps?: { persistence?: unknown },
  ) => ReturnType<typeof getAuth>;
  getReactNativePersistence: (storage: typeof AsyncStorage) => unknown;
};

function createAuth() {
  try {
    return reactNativeAuth.initializeAuth(app, {
      persistence: reactNativeAuth.getReactNativePersistence(AsyncStorage),
    });
  } catch {
    return getAuth(app);
  }
}

function createFirestore() {
  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
      useFetchStreams: false,
    } as Parameters<typeof initializeFirestore>[1] & { useFetchStreams: boolean });
  } catch {
    return getFirestore(app);
  }
}

export const auth = createAuth();
export const db = createFirestore();
export const firestoreRegion = FIREBASE_REGION;

export default app;
