import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import i18n from './src/i18n';
import { registerNotificationDiagnostics } from './src/services/notificationDiagnostics';
import { initializeSentry, syncSentryUser } from './src/services/sentry';
import { ThemeProvider, useTheme } from './src/theme';
import { RootNavigator } from './src/navigation/RootNavigator';
import { useAuthStore } from './src/store/authStore';
import { useHealthConnectAutoSync } from './src/hooks/useHealthConnectAutoSync';

initializeSentry();

function AppContent() {
  const { scheme } = useTheme();
  const language = useAuthStore((state) => state.settings?.language);
  const user = useAuthStore((state) => state.user);
  const uid = user?.uid;

  useHealthConnectAutoSync(uid);

  React.useEffect(() => registerNotificationDiagnostics(), []);

  React.useEffect(() => {
    void i18n.changeLanguage(language ?? 'en');
  }, [language]);

  React.useEffect(() => {
    syncSentryUser(
      user
        ? {
            id: user.uid,
            email: user.email,
          }
        : null,
    );
  }, [user]);

  return (
    <>
      <RootNavigator />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </>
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
