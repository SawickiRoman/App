import * as Notifications from 'expo-notifications';
import { cancelWaterRemindersAsync, syncWaterReminderScheduleAsync } from '../notifications';

const mockCancelScheduledNotificationAsync =
  Notifications.cancelScheduledNotificationAsync as jest.Mock;
const mockGetAllScheduledNotificationsAsync =
  Notifications.getAllScheduledNotificationsAsync as jest.Mock;
const mockScheduleNotificationAsync = Notifications.scheduleNotificationAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
  mockScheduleNotificationAsync.mockResolvedValue('water-reminder-id');
});

describe('notifications water reminders', () => {
  it('schedules water reminders with stable identifiers instead of JSON data payloads', async () => {
    const scheduledCount = await syncWaterReminderScheduleAsync({
      enabled: true,
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
    });

    expect(scheduledCount).toBeGreaterThan(0);
    const firstRequest = mockScheduleNotificationAsync.mock.calls[0][0];
    expect(firstRequest.identifier).toEqual(expect.stringMatching(/^gofit\.water-reminder\.\d+$/));
    expect(firstRequest.content).not.toHaveProperty('data');
  });

  it('cancels identifier-based and legacy data-based water reminders', async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValueOnce([
      {
        identifier: 'gofit.water-reminder.1770000000000',
        content: { data: undefined },
      },
      {
        identifier: 'legacy-water',
        content: { data: { type: 'water-reminder' } },
      },
      {
        identifier: 'meal-reminder',
        content: { data: { type: 'meal-reminder' } },
      },
    ]);

    await cancelWaterRemindersAsync();

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'gofit.water-reminder.1770000000000',
    );
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith('legacy-water');
  });
});
