import * as Notifications from 'expo-notifications';
import {
  cancelWeightReminderAsync,
  isWeightReminderEnabledAsync,
  scheduleWeeklyWeightReminderAsync,
} from '../weightReminders';

jest.mock('expo-notifications', () => ({
  AndroidImportance: {
    DEFAULT: 'default',
  },
  IosAuthorizationStatus: {
    PROVISIONAL: 'provisional',
  },
  SchedulableTriggerInputTypes: {
    WEEKLY: 'weekly',
  },
  cancelScheduledNotificationAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));

const mockCancelScheduledNotificationAsync =
  Notifications.cancelScheduledNotificationAsync as jest.Mock;
const mockGetAllScheduledNotificationsAsync =
  Notifications.getAllScheduledNotificationsAsync as jest.Mock;
const mockGetPermissionsAsync = Notifications.getPermissionsAsync as jest.Mock;
const mockRequestPermissionsAsync = Notifications.requestPermissionsAsync as jest.Mock;
const mockScheduleNotificationAsync = Notifications.scheduleNotificationAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
  mockGetPermissionsAsync.mockResolvedValue({ granted: true });
  mockRequestPermissionsAsync.mockResolvedValue({ granted: true });
  mockScheduleNotificationAsync.mockResolvedValue('weight-reminder-id');
});

describe('weightReminders', () => {
  it('schedules one recurring selected week-start 09:00 reminder after clearing old weight reminders', async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValueOnce([
      {
        identifier: 'gofit.weight-reminder.weekly',
        content: {
          data: undefined,
        },
      },
      {
        identifier: 'water',
        content: {
          data: {
            type: 'water-reminder',
          },
        },
      },
    ]);

    await expect(scheduleWeeklyWeightReminderAsync('sunday')).resolves.toBe(true);

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'gofit.weight-reminder.weekly',
    );
    expect(mockCancelScheduledNotificationAsync).not.toHaveBeenCalledWith('water');
    const request = mockScheduleNotificationAsync.mock.calls[0][0];
    expect(request.identifier).toBe('gofit.weight-reminder.weekly');
    expect(request.content).not.toHaveProperty('data');
    expect(request.trigger).toEqual(
      expect.objectContaining({
        type: 'weekly',
        weekday: 1,
        hour: 9,
        minute: 0,
      }),
    );
  });

  it('schedules Monday when Monday is the selected week start', async () => {
    await expect(scheduleWeeklyWeightReminderAsync('monday')).resolves.toBe(true);

    expect(mockScheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: expect.objectContaining({
          type: 'weekly',
          weekday: 2,
          hour: 9,
          minute: 0,
        }),
      }),
    );
  });

  it('does not use repeating time interval triggers for weight reminders', async () => {
    await expect(scheduleWeeklyWeightReminderAsync('monday')).resolves.toBe(true);

    expect(mockScheduleNotificationAsync).not.toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: expect.objectContaining({
          type: 'timeInterval',
          repeats: true,
        }),
      }),
    );
  });

  it('does not schedule when notification permission is denied', async () => {
    mockGetPermissionsAsync.mockResolvedValueOnce({ granted: false });
    mockRequestPermissionsAsync.mockResolvedValueOnce({ granted: false });

    await expect(scheduleWeeklyWeightReminderAsync()).resolves.toBe(false);

    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('cancels only scheduled weight reminders', async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValueOnce([
      {
        identifier: 'weight-a',
        content: { data: { type: 'weight-reminder' } },
      },
      {
        identifier: 'gofit.weight-reminder.weekly',
        content: { data: undefined },
      },
      {
        identifier: 'meal-a',
        content: { data: { type: 'meal-reminder' } },
      },
    ]);

    await cancelWeightReminderAsync();

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith('weight-a');
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'gofit.weight-reminder.weekly',
    );
  });

  it('reports enabled when a weight reminder is scheduled', async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValueOnce([
      {
        identifier: 'gofit.weight-reminder.weekly',
        content: { data: undefined },
      },
    ]);

    await expect(isWeightReminderEnabledAsync()).resolves.toBe(true);
  });
});
