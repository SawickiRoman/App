import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const DIAGNOSTIC_LOG_PREFIX = '[NOTIF_DIAG]';
const TWO_MINUTES_MS = 2 * 60 * 1000;
const DIAGNOSTIC_NOTIFICATION_IDENTIFIER_PREFIX = 'gofit.notification-diagnostic.';

type DiagnosticDetails = Record<string, unknown>;

type DiagnosticGlobal = typeof globalThis & {
  GoFitNotificationDiagnostics?: {
    scheduleTwoMinuteTest: () => Promise<string | null>;
    printPending: () => Promise<void>;
  };
};

function isNotificationDiagnosticsEnabled(): boolean {
  return __DEV__;
}

function getTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function describeLocalDate(date: Date): string {
  return `${date.toLocaleString()} (${getTimezone()})`;
}

function summarizePermissions(permissions: Notifications.NotificationPermissionsStatus) {
  return {
    granted: permissions.granted,
    status: permissions.status,
    canAskAgain: permissions.canAskAgain,
    expires: permissions.expires,
    android: permissions.android,
    ios: permissions.ios,
  };
}

function summarizeScheduledNotification(request: Notifications.NotificationRequest) {
  return {
    identifier: request.identifier,
    title: request.content.title,
    body: request.content.body,
    data: request.content.data,
    trigger: request.trigger,
  };
}

function stringifyDiagnosticPayload(payload: DiagnosticDetails): string {
  return JSON.stringify(payload, (_key, value) => {
    if (value instanceof Error) {
      return {
        name: value.name,
        message: value.message,
        stack: value.stack,
      };
    }

    return value;
  });
}

export async function logNotificationDiagnosticAsync(
  event: string,
  details: DiagnosticDetails = {},
): Promise<void> {
  if (!isNotificationDiagnosticsEnabled()) {
    return;
  }

  const loggedAt = new Date();
  const [permissionsResult, pendingResult] = await Promise.allSettled([
    Notifications.getPermissionsAsync(),
    Notifications.getAllScheduledNotificationsAsync(),
  ]);
  const permissions =
    permissionsResult.status === 'fulfilled'
      ? summarizePermissions(permissionsResult.value)
      : {
          error:
            permissionsResult.reason instanceof Error
              ? permissionsResult.reason.message
              : String(permissionsResult.reason),
        };
  const pendingQueueCount =
    pendingResult.status === 'fulfilled'
      ? pendingResult.value.length
      : {
          error:
            pendingResult.reason instanceof Error
              ? pendingResult.reason.message
              : String(pendingResult.reason),
        };

  console.info(
    DIAGNOSTIC_LOG_PREFIX,
    stringifyDiagnosticPayload({
      event,
      loggedAt: loggedAt.toISOString(),
      timezone: getTimezone(),
      timezoneOffsetMinutes: loggedAt.getTimezoneOffset(),
      platform: Platform.OS,
      platformVersion: Platform.Version,
      notificationPermission: permissions,
      pendingQueueCount,
      ...details,
    }),
  );
}

export async function printPendingNotificationDiagnosticsAsync(): Promise<void> {
  if (!isNotificationDiagnosticsEnabled()) {
    return;
  }

  const pending = await Notifications.getAllScheduledNotificationsAsync();

  await logNotificationDiagnosticAsync('pending_notifications_snapshot', {
    pendingNotifications: pending.map(summarizeScheduledNotification),
  });
}

export async function scheduleNotificationTimingDiagnosticAsync(): Promise<string | null> {
  if (!isNotificationDiagnosticsEnabled()) {
    return null;
  }

  const fireAt = new Date(Date.now() + TWO_MINUTES_MS);
  const identifier = `${DIAGNOSTIC_NOTIFICATION_IDENTIFIER_PREFIX}${fireAt.getTime()}`;
  const trigger: Notifications.DateTriggerInput = {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date: fireAt,
  };

  const scheduledIdentifier = await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: 'GoFit notification timing test',
      body: `Expected at ${fireAt.toISOString()} / ${describeLocalDate(fireAt)}`,
      sound: false,
      data: {
        type: 'notification-diagnostic',
        expectedFireAt: fireAt.toISOString(),
      },
    },
    trigger,
  });

  await logNotificationDiagnosticAsync('diagnostic_test_scheduled', {
    kind: 'diagnostic',
    identifier: scheduledIdentifier,
    triggerType: 'date',
    expectedFireAt: fireAt.toISOString(),
    expectedLocalFireTime: describeLocalDate(fireAt),
    scheduledAt: new Date().toISOString(),
    trigger,
  });
  await printPendingNotificationDiagnosticsAsync();

  return scheduledIdentifier;
}

export function registerNotificationDiagnostics(): () => void {
  if (!isNotificationDiagnosticsEnabled()) {
    return () => undefined;
  }

  const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
    void logNotificationDiagnosticAsync('notification_received', {
      kind: notification.request.content.data?.type ?? 'unknown',
      identifier: notification.request.identifier,
      trigger: notification.request.trigger,
      content: notification.request.content,
      receivedAt: new Date().toISOString(),
    });
  });
  const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
    void logNotificationDiagnosticAsync('notification_response_received', {
      kind: response.notification.request.content.data?.type ?? 'unknown',
      identifier: response.notification.request.identifier,
      actionIdentifier: response.actionIdentifier,
      trigger: response.notification.request.trigger,
      content: response.notification.request.content,
      respondedAt: new Date().toISOString(),
    });
  });
  const diagnosticGlobal = globalThis as DiagnosticGlobal;
  const previousDiagnostics = diagnosticGlobal.GoFitNotificationDiagnostics;

  diagnosticGlobal.GoFitNotificationDiagnostics = {
    scheduleTwoMinuteTest: scheduleNotificationTimingDiagnosticAsync,
    printPending: printPendingNotificationDiagnosticsAsync,
  };

  void logNotificationDiagnosticAsync('diagnostics_registered', {
    actions: [
      'GoFitNotificationDiagnostics.scheduleTwoMinuteTest',
      'GoFitNotificationDiagnostics.printPending',
    ],
  });

  return () => {
    receivedSubscription.remove();
    responseSubscription.remove();

    if (previousDiagnostics) {
      diagnosticGlobal.GoFitNotificationDiagnostics = previousDiagnostics;
    } else {
      delete diagnosticGlobal.GoFitNotificationDiagnostics;
    }
  };
}
