import 'dotenv/config';
import type { ConfigContext, ExpoConfig } from 'expo/config';

export const resolveSubscriptionGateBuildValue = (value?: string): boolean => value !== 'false';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'GoFit',
  slug: 'gofit',
  scheme: 'com.gofit.app',
  version: '1.0.2',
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
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
    permissions: [
      'com.android.vending.BILLING',
      'android.permission.RECORD_AUDIO',
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.ACTIVITY_RECOGNITION',
      'android.permission.health.READ_STEPS',
      'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
      'android.permission.health.READ_SLEEP',
      'android.permission.health.READ_WEIGHT',
    ],
    package: 'org.gofit.app',
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    '@react-native-firebase/app',
    '@react-native-firebase/app-check',
    '@react-native-google-signin/google-signin',
    '@sentry/react-native',
    './plugins/withPurchaseSafeLaunchMode',
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
        },
      },
    ],
    'expo-health-connect',
    'expo-iap',
    'expo-localization',
    'expo-secure-store',
    [
      'expo-notifications',
      {
        icon: './assets/notification-icon.png',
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
    eas: {
      projectId: '88855a9d-023a-432a-8501-1f98f985c8cc',
    },
    firebaseApiKey: process.env.FIREBASE_API_KEY,
    firebaseAuthDomain: process.env.FIREBASE_AUTH_DOMAIN,
    firebaseProjectId: process.env.FIREBASE_PROJECT_ID,
    firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
    firebaseAppId: process.env.FIREBASE_APP_ID,
    firebaseAppCheckDebugToken: process.env.FIREBASE_APP_CHECK_DEBUG_TOKEN,
    googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID,
    googleAndroidClientId: process.env.GOOGLE_ANDROID_CLIENT_ID,
    googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID,
    huaweiAppGalleryAppId: process.env.HUAWEI_APPGALLERY_APP_ID,
    huaweiHealthKitEnabled: process.env.HUAWEI_HEALTH_KIT_ENABLED === 'true',
    glitchTipDsn: process.env.EXPO_PUBLIC_GLITCHTIP_DSN,
    revenueCatAppleApiKey: process.env.EXPO_PUBLIC_REVENUECAT_APPLE_API_KEY,
    revenueCatGoogleApiKey: process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY,
    subscriptionGateEnabled: resolveSubscriptionGateBuildValue(
      process.env.SUBSCRIPTION_GATE_ENABLED,
    ),
  },
});
