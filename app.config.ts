import 'dotenv/config';
import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'GoFit',
  slug: 'gofit',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#0F172A',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.gofit.app',
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0F172A',
    },
    googleServicesFile: './google-services.json',
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
    package: 'com.gofit.app',
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    '@sentry/react-native',
    'expo-localization',
    'expo-secure-store',
    'expo-location',
    [
      'expo-notifications',
      {
        icon: './assets/adaptive-icon.png',
        color: '#0EA5E9',
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: 'Allow GoFit to scan food barcodes for meal logging.',
        recordAudioAndroid: false,
      },
    ],
  ],
  extra: {
    firebaseApiKey: process.env.FIREBASE_API_KEY,
    firebaseAuthDomain: process.env.FIREBASE_AUTH_DOMAIN,
    firebaseProjectId: process.env.FIREBASE_PROJECT_ID,
    firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
    firebaseAppId: process.env.FIREBASE_APP_ID,
    googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID,
    googleAndroidClientId: process.env.GOOGLE_ANDROID_CLIENT_ID,
    googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID,
    weatherFunctionUrl: process.env.WEATHER_FUNCTION_URL,
    sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  },
});
