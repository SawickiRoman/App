import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra ?? {};
const glitchTipDsn = extra.glitchTipDsn as string | undefined;

let hasInitializedGlitchTip = false;

export function initializeGlitchTip(): void {
  if (hasInitializedGlitchTip || !glitchTipDsn) {
    return;
  }

  Sentry.init({
    dsn: glitchTipDsn,
    enableAutoSessionTracking: false,
    tracesSampleRate: 0,
    enableNativeFramesTracking: true,
    sendDefaultPii: false,
  });

  hasInitializedGlitchTip = true;
}

export function captureAppException(error: unknown, componentStack?: string): void {
  if (!hasInitializedGlitchTip) {
    return;
  }

  Sentry.withScope((scope) => {
    if (componentStack) {
      scope.setContext('react_error_boundary', {
        componentStack,
      });
    }

    Sentry.captureException(error);
  });
}

export function syncGlitchTipUser(user: { id: string } | null): void {
  if (!hasInitializedGlitchTip) {
    return;
  }

  Sentry.setUser(user ? { id: user.id } : null);
}

export function isGlitchTipEnabled(): boolean {
  return Boolean(glitchTipDsn);
}
