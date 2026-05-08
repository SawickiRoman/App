import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import i18n from '../i18n';
import type { UserSettingsDoc } from '../types/firestore';
import { buildReminderScheduleDates } from '../utils/reminders';

const WATER_REMINDER_CHANNEL_ID = 'water-reminders';
const WATER_REMINDER_NOTIFICATION_TYPE = 'water-reminder';
const WATER_REMINDER_NOTIFICATION_IDENTIFIER_PREFIX = 'gofit.water-reminder.';

let hasConfiguredNotifications = false;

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
}

export async function syncWaterReminderScheduleAsync(
  reminders: UserSettingsDoc['reminders'],
): Promise<number> {
  await configureNotificationsAsync();
  await cancelWaterRemindersAsync();

  if (!reminders.enabled) {
    return 0;
  }

  const schedule = buildReminderScheduleDates({
    intervalMinutes: reminders.intervalMinutes,
    quietHours: reminders.quietHours,
  });

  const title = i18n.t('reminders.notificationTitle');
  const body = i18n.t('reminders.notificationBody');

  await Promise.all(
    schedule.map((date) => {
      const content: Notifications.NotificationContentInput = {
        title,
        body,
        sound: false,
      };

      const trigger: Notifications.DateTriggerInput = {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        ...(Platform.OS === 'android' ? { channelId: WATER_REMINDER_CHANNEL_ID } : {}),
      };

      return Notifications.scheduleNotificationAsync({
        identifier: `${WATER_REMINDER_NOTIFICATION_IDENTIFIER_PREFIX}${date.getTime()}`,
        content,
        trigger,
      });
    }),
  );

  return schedule.length;
}
