import * as Notifications from 'expo-notifications';
import { cancelWaterRemindersAsync, syncWaterReminderScheduleAsync } from '../notifications';

const mockCancelScheduledNotificationAsync =
  Notifications.cancelScheduledNotificationAsync as jest.Mock;
const mockGetAllScheduledNotificationsAsync =
  Notifications.getAllScheduledNotificationsAsync as jest.Mock;
const mockScheduleNotificationAsync = Notifications.scheduleNotificationAsync as jest.Mock;

function getScheduledTrigger(callIndex: number) {
  return mockScheduleNotificationAsync.mock.calls[callIndex][0].trigger;
}

function createWaterReminderSettings(overrides = {}) {
  return {
    enabled: true,
    startTime: '08:00',
    intervalMinutes: 120,
    quietHours: {
      start: '22:00',
      end: '07:00',
    },
    updatedAt: '2026-04-15T10:03:45.250Z',
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
  mockScheduleNotificationAsync.mockResolvedValue('water-reminder-id');
});

afterEach(() => {
  jest.useRealTimers();
});

describe('notifications water reminders', () => {
  it('schedules water reminders with stable identifiers instead of JSON data payloads', async () => {
    const scheduledCount = await syncWaterReminderScheduleAsync(createWaterReminderSettings());

    expect(scheduledCount).toBeGreaterThan(0);
    const firstRequest = mockScheduleNotificationAsync.mock.calls[0][0];
    expect(firstRequest.identifier).toEqual(
      expect.stringMatching(/^gofit\.water-reminder\.daily\.\d{4}$/),
    );
    expect(firstRequest.content).not.toHaveProperty('data');
  });

  it('schedules recurring daily water reminders instead of a finite one-shot date queue', async () => {
    const scheduledCount = await syncWaterReminderScheduleAsync(createWaterReminderSettings());

    expect(scheduledCount).toBe(7);
    expect(mockScheduleNotificationAsync.mock.calls.map(([request]) => request.trigger)).toEqual([
      expect.objectContaining({ type: 'daily', hour: 8, minute: 0 }),
      expect.objectContaining({ type: 'daily', hour: 10, minute: 0 }),
      expect.objectContaining({ type: 'daily', hour: 12, minute: 0 }),
      expect.objectContaining({ type: 'daily', hour: 14, minute: 0 }),
      expect.objectContaining({ type: 'daily', hour: 16, minute: 0 }),
      expect.objectContaining({ type: 'daily', hour: 18, minute: 0 }),
      expect.objectContaining({ type: 'daily', hour: 20, minute: 0 }),
    ]);
    expect(getScheduledTrigger(0)).not.toHaveProperty('date');
  });

  it('does not use repeating time interval triggers for water reminders', async () => {
    await syncWaterReminderScheduleAsync(createWaterReminderSettings());

    expect(mockScheduleNotificationAsync.mock.calls).not.toEqual(
      expect.arrayContaining([
        [
          expect.objectContaining({
            trigger: expect.objectContaining({
              type: 'timeInterval',
              repeats: true,
            }),
          }),
        ],
      ]),
    );
  });

  it('schedules daily triggers from the saved start time anchor plus the selected interval', async () => {
    await syncWaterReminderScheduleAsync(
      createWaterReminderSettings({
        intervalMinutes: 30,
      }),
    );

    const triggers = mockScheduleNotificationAsync.mock.calls.map(([request]) => request.trigger);

    expect(triggers).toHaveLength(30);
    expect(triggers).toContainEqual(expect.objectContaining({ type: 'daily', hour: 8, minute: 0 }));
    expect(triggers).toContainEqual(
      expect.objectContaining({ type: 'daily', hour: 8, minute: 30 }),
    );
    expect(triggers).not.toContainEqual(
      expect.objectContaining({ type: 'daily', hour: 22, minute: 0 }),
    );
    expect(mockScheduleNotificationAsync.mock.calls[0][0].identifier).toBe(
      'gofit.water-reminder.daily.0700',
    );
  });

  it('cancels existing water reminders before scheduling rebuilt identifiers', async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValueOnce([
      {
        identifier: 'gofit.water-reminder.1770000000000',
        content: { data: undefined },
      },
    ]);

    await syncWaterReminderScheduleAsync(
      createWaterReminderSettings({
        intervalMinutes: 60,
      }),
    );

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'gofit.water-reminder.1770000000000',
    );
    expect(mockCancelScheduledNotificationAsync.mock.invocationCallOrder[0]).toBeLessThan(
      mockScheduleNotificationAsync.mock.invocationCallOrder[0],
    );
  });

  it('rebuilds scheduled daily triggers when the saved interval changes', async () => {
    const scheduledRequests: {
      identifier: string;
      content: { data?: Record<string, unknown> };
    }[] = [];

    mockGetAllScheduledNotificationsAsync.mockImplementation(async () => scheduledRequests);
    mockScheduleNotificationAsync.mockImplementation(async (request) => {
      scheduledRequests.push({
        identifier: request.identifier,
        content: request.content,
      });
      return request.identifier;
    });

    await syncWaterReminderScheduleAsync(
      createWaterReminderSettings({
        intervalMinutes: 120,
      }),
    );
    const firstTwoHourReminder = mockScheduleNotificationAsync.mock.calls[0][0];

    await syncWaterReminderScheduleAsync(
      createWaterReminderSettings({
        intervalMinutes: 30,
      }),
    );
    const firstThirtyMinuteReminder = mockScheduleNotificationAsync.mock.calls[7][0];

    expect(firstTwoHourReminder.identifier).toBe('gofit.water-reminder.daily.0800');
    expect(firstThirtyMinuteReminder.trigger).toEqual(
      expect.objectContaining({ type: 'daily', hour: 7, minute: 0 }),
    );
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      firstTwoHourReminder.identifier,
    );
    expect(mockCancelScheduledNotificationAsync.mock.invocationCallOrder[0]).toBeLessThan(
      mockScheduleNotificationAsync.mock.invocationCallOrder[7],
    );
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
