import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import i18n from '../i18n';
import type { UserSettingsDoc } from '../types/firestore';
import { logNotificationDiagnosticAsync } from './notificationDiagnostics';

const WEIGHT_REMINDER_CHANNEL_ID = 'weight-reminders';
export const WEIGHT_REMINDER_NOTIFICATION_TYPE = 'weight-reminder';
const WEIGHT_REMINDER_NOTIFICATION_IDENTIFIER = 'gofit.weight-reminder.weekly';

let hasConfiguredWeightReminderNotifications = false;

export function isWeightReminderNotificationData(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    'type' in data &&
    data.type === WEIGHT_REMINDER_NOTIFICATION_TYPE
  );
}

export function isWeightReminderNotificationIdentifier(identifier: unknown): boolean {
  return identifier === WEIGHT_REMINDER_NOTIFICATION_IDENTIFIER;
}

export function isWeightReminderNotificationRequest(
  request: Pick<Notifications.NotificationRequest, 'identifier' | 'content'>,
): boolean {
  return (
    isWeightReminderNotificationIdentifier(request.identifier) ||
    isWeightReminderNotificationData(request.content.data)
  );
}

export async function configureWeightReminderNotificationsAsync(): Promise<void> {
  if (hasConfiguredWeightReminderNotifications) {
    return;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(WEIGHT_REMINDER_CHANNEL_ID, {
      name: i18n.t('weight.reminderChannelName'),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  hasConfiguredWeightReminderNotifications = true;
}

async function requestWeightReminderPermissionAsync(): Promise<boolean> {
  await configureWeightReminderNotificationsAsync();

  const existing = await Notifications.getPermissionsAsync();
  if (
    existing.granted ||
    existing.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return true;
  }

  const requested = await Notifications.requestPermissionsAsync();
  return (
    requested.granted || requested.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

export async function cancelWeightReminderAsync(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const matching = scheduled.filter((entry) => isWeightReminderNotificationRequest(entry));

  await Promise.all(
    matching.map((entry) => Notifications.cancelScheduledNotificationAsync(entry.identifier)),
  );

  await Promise.all(
    matching.map((entry) =>
      logNotificationDiagnosticAsync('weight_reminder_cancelled', {
        kind: 'weight',
        identifier: entry.identifier,
        trigger: entry.trigger,
        cancelledAt: new Date().toISOString(),
      }),
    ),
  );
}

export function getWeightReminderWeekday(weekStart: UserSettingsDoc['weekStart']): number {
  return weekStart === 'sunday' ? 1 : 2;
}

export async function scheduleWeeklyWeightReminderAsync(
  weekStart: UserSettingsDoc['weekStart'] = 'monday',
): Promise<boolean> {
  const granted = await requestWeightReminderPermissionAsync();

  if (!granted) {
    return false;
  }

  await cancelWeightReminderAsync();

  const content: Notifications.NotificationContentInput = {
    title: i18n.t('weight.reminderNotificationTitle'),
    body: i18n.t('weight.reminderNotificationBody'),
    sound: false,
  };
  const trigger: Notifications.WeeklyTriggerInput = {
    type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
    weekday: getWeightReminderWeekday(weekStart),
    hour: 9,
    minute: 0,
    ...(Platform.OS === 'android' ? { channelId: WEIGHT_REMINDER_CHANNEL_ID } : {}),
  };

  try {
    const scheduledIdentifier = await Notifications.scheduleNotificationAsync({
      identifier: WEIGHT_REMINDER_NOTIFICATION_IDENTIFIER,
      content,
      trigger,
    });

    await logNotificationDiagnosticAsync('weight_reminder_scheduled', {
      kind: 'weight',
      identifier: scheduledIdentifier,
      triggerType: trigger.type,
      expectedLocalFireTime: `weekly weekday=${trigger.weekday} ${String(trigger.hour).padStart(2, '0')}:${String(trigger.minute).padStart(2, '0')} local`,
      scheduledAt: new Date().toISOString(),
      trigger,
    });
  } catch (error) {
    await logNotificationDiagnosticAsync('weight_reminder_schedule_failed', {
      kind: 'weight',
      identifier: WEIGHT_REMINDER_NOTIFICATION_IDENTIFIER,
      triggerType: trigger.type,
      expectedLocalFireTime: `weekly weekday=${trigger.weekday} ${String(trigger.hour).padStart(2, '0')}:${String(trigger.minute).padStart(2, '0')} local`,
      scheduledAt: new Date().toISOString(),
      trigger,
      error,
    });
    throw error;
  }
  return true;
}

export async function isWeightReminderEnabledAsync(): Promise<boolean> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.some((entry) => isWeightReminderNotificationRequest(entry));
}
