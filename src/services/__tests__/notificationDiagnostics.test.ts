import * as Notifications from 'expo-notifications';
import {
  registerNotificationDiagnostics,
  scheduleNotificationTimingDiagnosticAsync,
} from '../notificationDiagnostics';

const mockAddNotificationReceivedListener =
  Notifications.addNotificationReceivedListener as jest.Mock;
const mockAddNotificationResponseReceivedListener =
  Notifications.addNotificationResponseReceivedListener as jest.Mock;
const mockGetAllScheduledNotificationsAsync =
  Notifications.getAllScheduledNotificationsAsync as jest.Mock;
const mockGetPermissionsAsync = Notifications.getPermissionsAsync as jest.Mock;
const mockScheduleNotificationAsync = Notifications.scheduleNotificationAsync as jest.Mock;

describe('notificationDiagnostics', () => {
  const originalInfo = console.info;
  const diagnosticGlobal = globalThis as typeof globalThis & {
    GoFitNotificationDiagnostics?: {
      scheduleTwoMinuteTest: () => Promise<string | null>;
      printPending: () => Promise<void>;
    };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-05-26T10:00:00.000Z'));
    console.info = jest.fn();
    delete diagnosticGlobal.GoFitNotificationDiagnostics;
    mockGetPermissionsAsync.mockResolvedValue({ granted: true, status: 'granted' });
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
    mockScheduleNotificationAsync.mockResolvedValue('diagnostic-id');
  });

  afterEach(() => {
    jest.useRealTimers();
    console.info = originalInfo;
    delete diagnosticGlobal.GoFitNotificationDiagnostics;
  });

  it('registers dev listeners and exposes the two-minute diagnostic action', () => {
    const removeReceived = jest.fn();
    const removeResponse = jest.fn();
    mockAddNotificationReceivedListener.mockReturnValueOnce({ remove: removeReceived });
    mockAddNotificationResponseReceivedListener.mockReturnValueOnce({ remove: removeResponse });

    const unregister = registerNotificationDiagnostics();

    expect(mockAddNotificationReceivedListener).toHaveBeenCalledTimes(1);
    expect(mockAddNotificationResponseReceivedListener).toHaveBeenCalledTimes(1);
    expect(diagnosticGlobal.GoFitNotificationDiagnostics?.scheduleTwoMinuteTest).toBe(
      scheduleNotificationTimingDiagnosticAsync,
    );

    unregister();

    expect(removeReceived).toHaveBeenCalledTimes(1);
    expect(removeResponse).toHaveBeenCalledTimes(1);
    expect(diagnosticGlobal.GoFitNotificationDiagnostics).toBeUndefined();
  });

  it('schedules a two-minute date trigger and logs pending notification state', async () => {
    await expect(scheduleNotificationTimingDiagnosticAsync()).resolves.toBe('diagnostic-id');

    const request = mockScheduleNotificationAsync.mock.calls[0][0];
    expect(request.content.title).toBe('GoFit notification timing test');
    expect(request.content.body).toContain('2026-05-26T10:02:00.000Z');
    expect(request.trigger).toEqual({
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date('2026-05-26T10:02:00.000Z'),
    });
    expect(mockGetPermissionsAsync).toHaveBeenCalled();
    expect(mockGetAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(console.info).toHaveBeenCalledWith(
      '[NOTIF_DIAG]',
      expect.stringContaining('"event":"diagnostic_test_scheduled"'),
    );
  });
});
