import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra ?? {};
const sentryDsn = extra.sentryDsn as string | undefined;

let hasInitializedSentry = false;

export function initializeSentry(): void {
  if (hasInitializedSentry || !sentryDsn) {
    return;
  }

  Sentry.init({
    dsn: sentryDsn,
    tracesSampleRate: 0.2,
    enableNativeFramesTracking: true,
    sendDefaultPii: false,
  });

  hasInitializedSentry = true;
}

export function captureAppException(error: unknown, componentStack?: string): void {
  if (!hasInitializedSentry) {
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

export function syncSentryUser(user: { id: string; email?: string | null } | null): void {
  if (!hasInitializedSentry) {
    return;
  }

  Sentry.setUser(
    user
      ? {
          id: user.id,
          email: user.email ?? undefined,
        }
      : null,
  );
}

export function isSentryEnabled(): boolean {
  return Boolean(sentryDsn);
}
