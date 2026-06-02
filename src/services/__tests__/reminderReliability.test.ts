import { NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  assertWaterReminderSchedulingReadyAsync,
  getReminderReliabilityStatusAsync,
} from '../reminderReliability';

const mockGetPermissionsAsync = Notifications.getPermissionsAsync as jest.Mock;
const nativeReminderReliability = NativeModules.GoFitReminderReliability as {
  canScheduleExactAlarms: jest.Mock;
  isBatteryOptimizationEnabled: jest.Mock;
};

function setPlatform(os: 'android' | 'ios', version: number | string = 34) {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    get: () => os,
  });
  Object.defineProperty(Platform, 'Version', {
    configurable: true,
    get: () => version,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  setPlatform('android', 34);
  mockGetPermissionsAsync.mockResolvedValue({ granted: true });
  nativeReminderReliability.canScheduleExactAlarms.mockResolvedValue(true);
  nativeReminderReliability.isBatteryOptimizationEnabled.mockResolvedValue(false);
});

describe('reminderReliability', () => {
  it('reports iOS as ready when notification permission is granted', async () => {
    setPlatform('ios', '17.0');

    await expect(getReminderReliabilityStatusAsync()).resolves.toEqual({
      platform: 'ios',
      notificationGranted: true,
      exactAlarmAvailable: true,
      batteryOptimizationEnabled: false,
    });
    expect(nativeReminderReliability.canScheduleExactAlarms).not.toHaveBeenCalled();
    expect(nativeReminderReliability.isBatteryOptimizationEnabled).not.toHaveBeenCalled();
  });

  it('does not require exact alarm permission below Android 12', async () => {
    setPlatform('android', 30);
    nativeReminderReliability.canScheduleExactAlarms.mockResolvedValue(false);

    await expect(getReminderReliabilityStatusAsync()).resolves.toEqual({
      platform: 'android',
      notificationGranted: true,
      exactAlarmAvailable: true,
      batteryOptimizationEnabled: false,
    });
    expect(nativeReminderReliability.canScheduleExactAlarms).not.toHaveBeenCalled();
  });

  it('blocks Android 12+ scheduling when exact alarms are unavailable', async () => {
    nativeReminderReliability.canScheduleExactAlarms.mockResolvedValue(false);

    await expect(getReminderReliabilityStatusAsync()).resolves.toEqual({
      platform: 'android',
      notificationGranted: true,
      exactAlarmAvailable: false,
      batteryOptimizationEnabled: false,
      blockingReason: 'missingExactAlarmPermission',
    });
    await expect(assertWaterReminderSchedulingReadyAsync()).rejects.toMatchObject({
      code: 'missingExactAlarmPermission',
    });
  });

  it('treats battery optimization as a warning instead of a scheduling blocker', async () => {
    nativeReminderReliability.isBatteryOptimizationEnabled.mockResolvedValue(true);

    await expect(assertWaterReminderSchedulingReadyAsync()).resolves.toEqual({
      platform: 'android',
      notificationGranted: true,
      exactAlarmAvailable: true,
      batteryOptimizationEnabled: true,
      warningReason: 'batteryOptimizationEnabled',
    });
  });
});
