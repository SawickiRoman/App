import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import i18n from '../i18n';
import { buildDailyReminderScheduleTimes } from '../utils/reminders';
import { logNotificationDiagnosticAsync } from './notificationDiagnostics';
import type { LocalWaterReminderSettings } from './localReminderSettings';
import {
  assertWaterReminderSchedulingReadyAsync,
  type ReminderReliabilityStatus,
} from './reminderReliability';

const WATER_REMINDER_CHANNEL_ID = 'water-reminders';
const WATER_REMINDER_NOTIFICATION_TYPE = 'water-reminder';
const WATER_REMINDER_NOTIFICATION_IDENTIFIER_PREFIX = 'gofit.water-reminder.';
const WATER_REMINDER_DAILY_IDENTIFIER_PREFIX = `${WATER_REMINDER_NOTIFICATION_IDENTIFIER_PREFIX}daily.`;

let hasConfiguredNotifications = false;

export interface WaterReminderScheduleResult {
  scheduledCount: number;
  reliabilityStatus?: ReminderReliabilityStatus;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function configureNotificationsAsync(): Promise<void> {
  if (hasConfiguredNotifications) {
    return;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(WATER_REMINDER_CHANNEL_ID, {
      name: i18n.t('reminders.channelName'),
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0EA5E9',
    });
  }

  hasConfiguredNotifications = true;
}

export async function requestReminderPermissionAsync(): Promise<boolean> {
  await configureNotificationsAsync();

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

export async function cancelWaterRemindersAsync(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const matching = scheduled.filter(
    (entry) =>
      entry.identifier.startsWith(WATER_REMINDER_NOTIFICATION_IDENTIFIER_PREFIX) ||
      entry.content.data?.type === WATER_REMINDER_NOTIFICATION_TYPE,
  );

  await Promise.all(
    matching.map((entry) => Notifications.cancelScheduledNotificationAsync(entry.identifier)),
  );

  await Promise.all(
    matching.map((entry) =>
      logNotificationDiagnosticAsync('water_reminder_cancelled', {
        kind: 'water',
        identifier: entry.identifier,
        trigger: entry.trigger,
        cancelledAt: new Date().toISOString(),
      }),
    ),
  );
}

export async function syncWaterReminderScheduleAsync(
  reminders: LocalWaterReminderSettings,
): Promise<WaterReminderScheduleResult> {
  await configureNotificationsAsync();

  if (!reminders.enabled) {
    await cancelWaterRemindersAsync();
    return { scheduledCount: 0 };
  }

  const reliabilityStatus = await assertWaterReminderSchedulingReadyAsync();
  await cancelWaterRemindersAsync();

  const schedule = buildDailyReminderScheduleTimes({
    intervalMinutes: reminders.intervalMinutes,
    quietHours: reminders.quietHours,
  });

  const title = i18n.t('reminders.notificationTitle');
  const body = i18n.t('reminders.notificationBody');

  await Promise.all(
    schedule.map(async ({ hour, minute }) => {
      const content: Notifications.NotificationContentInput = {
        title,
        body,
        sound: false,
      };

      const trigger: Notifications.DailyTriggerInput = {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        ...(Platform.OS === 'android' ? { channelId: WATER_REMINDER_CHANNEL_ID } : {}),
      };
      const timeKey = `${String(hour).padStart(2, '0')}${String(minute).padStart(2, '0')}`;
      const identifier = `${WATER_REMINDER_DAILY_IDENTIFIER_PREFIX}${timeKey}`;

      try {
        const scheduledIdentifier = await Notifications.scheduleNotificationAsync({
          identifier,
          content,
          trigger,
        });

        await logNotificationDiagnosticAsync('water_reminder_scheduled', {
          kind: 'water',
          identifier: scheduledIdentifier,
          triggerType: trigger.type,
          expectedLocalFireTime: `daily ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} local`,
          scheduledAt: new Date().toISOString(),
          reliabilityStatus,
          trigger,
        });
      } catch (error) {
        await logNotificationDiagnosticAsync('water_reminder_schedule_failed', {
          kind: 'water',
          identifier,
          triggerType: trigger.type,
          expectedLocalFireTime: `daily ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} local`,
          scheduledAt: new Date().toISOString(),
          reliabilityStatus,
          trigger,
          error,
        });
        throw error;
      }
    }),
  );

  return {
    scheduledCount: schedule.length,
    reliabilityStatus,
  };
}
