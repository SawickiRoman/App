import { Linking, NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

type ReminderPlatform = typeof Platform.OS;

export type ReminderReliabilityBlockingReason =
  | 'missingNotificationPermission'
  | 'missingExactAlarmPermission';
export type ReminderReliabilityWarningReason = 'batteryOptimizationEnabled';

export interface ReminderReliabilityStatus {
  platform: ReminderPlatform;
  notificationGranted: boolean;
  exactAlarmAvailable: boolean;
  batteryOptimizationEnabled: boolean;
  blockingReason?: ReminderReliabilityBlockingReason;
  warningReason?: ReminderReliabilityWarningReason;
}

interface NativeReminderReliabilityModule {
  canScheduleExactAlarms: () => Promise<boolean>;
  openExactAlarmSettings: () => Promise<void>;
  isBatteryOptimizationEnabled: () => Promise<boolean>;
  openAppBatterySettings: () => Promise<void>;
}

const ANDROID_12_API_LEVEL = 31;

function getNativeReminderReliabilityModule(): NativeReminderReliabilityModule | undefined {
  return NativeModules.GoFitReminderReliability as NativeReminderReliabilityModule | undefined;
}

function getAndroidApiLevel(): number {
  const version = Platform.Version;
  return typeof version === 'number' ? version : Number.parseInt(String(version), 10);
}

function isNotificationPermissionGranted(
  permissions: Notifications.NotificationPermissionsStatus,
): boolean {
  return (
    permissions.granted ||
    permissions.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

async function canScheduleExactAlarmsAsync(): Promise<boolean> {
  if (Platform.OS !== 'android' || getAndroidApiLevel() < ANDROID_12_API_LEVEL) {
    return true;
  }

  const nativeModule = getNativeReminderReliabilityModule();
  if (!nativeModule) {
    return false;
  }

  return nativeModule.canScheduleExactAlarms();
}

async function isBatteryOptimizationEnabledAsync(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  const nativeModule = getNativeReminderReliabilityModule();
  if (!nativeModule) {
    return false;
  }

  return nativeModule.isBatteryOptimizationEnabled();
}

export class ReminderSchedulingBlockedError extends Error {
  code: ReminderReliabilityBlockingReason;
  status: ReminderReliabilityStatus;

  constructor(code: ReminderReliabilityBlockingReason, status?: ReminderReliabilityStatus) {
    super(code);
    this.name = 'ReminderSchedulingBlockedError';
    this.code = code;
    this.status =
      status ??
      ({
        platform: Platform.OS,
        notificationGranted: code !== 'missingNotificationPermission',
        exactAlarmAvailable: code !== 'missingExactAlarmPermission',
        batteryOptimizationEnabled: false,
        blockingReason: code,
      } satisfies ReminderReliabilityStatus);
  }
}

export async function getReminderReliabilityStatusAsync(): Promise<ReminderReliabilityStatus> {
  const permissions = await Notifications.getPermissionsAsync();
  const notificationGranted = isNotificationPermissionGranted(permissions);
  const exactAlarmAvailable = await canScheduleExactAlarmsAsync();
  const batteryOptimizationEnabled = await isBatteryOptimizationEnabledAsync();
  const blockingReason: ReminderReliabilityBlockingReason | undefined = !notificationGranted
    ? 'missingNotificationPermission'
    : !exactAlarmAvailable
      ? 'missingExactAlarmPermission'
      : undefined;
  const warningReason: ReminderReliabilityWarningReason | undefined =
    batteryOptimizationEnabled && !blockingReason ? 'batteryOptimizationEnabled' : undefined;

  return {
    platform: Platform.OS,
    notificationGranted,
    exactAlarmAvailable,
    batteryOptimizationEnabled,
    ...(blockingReason ? { blockingReason } : {}),
    ...(warningReason ? { warningReason } : {}),
  };
}

export async function assertWaterReminderSchedulingReadyAsync(): Promise<ReminderReliabilityStatus> {
  const status = await getReminderReliabilityStatusAsync();

  if (status.blockingReason) {
    throw new ReminderSchedulingBlockedError(status.blockingReason, status);
  }

  return status;
}

export async function openExactAlarmSettingsAsync(): Promise<void> {
  const nativeModule = getNativeReminderReliabilityModule();
  if (Platform.OS === 'android' && nativeModule) {
    await nativeModule.openExactAlarmSettings();
    return;
  }

  await Linking.openSettings();
}

export async function openBatterySettingsAsync(): Promise<void> {
  const nativeModule = getNativeReminderReliabilityModule();
  if (Platform.OS === 'android' && nativeModule) {
    await nativeModule.openAppBatterySettings();
    return;
  }

  await Linking.openSettings();
}
