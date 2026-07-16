import React from 'react';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import i18n from './src/i18n';
import { registerNotificationDiagnostics } from './src/services/notificationDiagnostics';
import { initializeGlitchTip, syncGlitchTipUser } from './src/services/glitchtip';
import { ThemeProvider, useTheme } from './src/theme';
import { RootNavigator } from './src/navigation/RootNavigator';
import { useAuthStore } from './src/store/authStore';
import { useHealthConnectAutoSync } from './src/hooks/useHealthConnectAutoSync';
import { ProductWalkthroughOverlay } from './src/features/productWalkthrough/ProductWalkthroughOverlay';
import { ProductWalkthroughHost } from './src/features/productWalkthrough/ProductWalkthroughHost';
import { useProductWalkthroughStore } from './src/features/productWalkthrough/productWalkthroughStore';
import {
  SubscriptionProvider,
  createRevenueCatSubscriptionGateway,
  getRevenueCatApiKey,
  isSubscriptionGateEnabled,
  useSubscription,
} from './src/subscriptions';

initializeGlitchTip();

interface RevenueCatExtraConfig {
  revenueCatAppleApiKey?: string;
  revenueCatGoogleApiKey?: string;
  subscriptionGateEnabled?: unknown;
}

function getRevenueCatExtraConfig(): RevenueCatExtraConfig {
  return (Constants.expoConfig?.extra ?? {}) as RevenueCatExtraConfig;
}

function ProductWalkthroughOverlayGate({
  subscriptionGateEnabled,
}: {
  subscriptionGateEnabled: boolean;
}) {
  const subscription = useSubscription();
  const canShowWalkthrough =
    !subscriptionGateEnabled ||
    subscription.developmentBypassActive ||
    subscription.status === 'active' ||
    subscription.status === 'idle';

  return canShowWalkthrough ? <ProductWalkthroughOverlay /> : null;
}

function AppContent() {
  const { scheme } = useTheme();
  const language = useAuthStore((state) => state.settings?.language);
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const uid = user?.uid;
  const loadProductWalkthrough = useProductWalkthroughStore((state) => state.loadForUser);
  const subscriptionUserId = user && profile?.onboardingComplete ? user.uid : null;
  const revenueCatExtra = React.useMemo(getRevenueCatExtraConfig, []);
  const subscriptionGateEnabled = React.useMemo(
    () => isSubscriptionGateEnabled(revenueCatExtra),
    [revenueCatExtra],
  );
  const subscriptionGateway = React.useMemo(() => {
    return createRevenueCatSubscriptionGateway({
      apiKey: getRevenueCatApiKey({
        apple: revenueCatExtra.revenueCatAppleApiKey,
        google: revenueCatExtra.revenueCatGoogleApiKey,
      }),
    });
  }, [revenueCatExtra]);

  useHealthConnectAutoSync(uid);

  React.useEffect(() => registerNotificationDiagnostics(), []);

  React.useEffect(() => {
    void loadProductWalkthrough(uid ?? null);
  }, [loadProductWalkthrough, uid]);

  React.useEffect(() => {
    void i18n.changeLanguage(language ?? 'en');
  }, [language]);

  React.useEffect(() => {
    syncGlitchTipUser(user ? { id: user.uid } : null);
  }, [user]);

  return (
    <SubscriptionProvider gateway={subscriptionGateway} userId={subscriptionUserId}>
      <ProductWalkthroughHost>
        <RootNavigator subscriptionGateEnabled={subscriptionGateEnabled} />
        <ProductWalkthroughOverlayGate subscriptionGateEnabled={subscriptionGateEnabled} />
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      </ProductWalkthroughHost>
    </SubscriptionProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppErrorBoundary>
          <AppContent />
        </AppErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
