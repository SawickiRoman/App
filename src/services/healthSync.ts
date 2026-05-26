import AsyncStorage from '@react-native-async-storage/async-storage';
import { format, subDays } from 'date-fns';
import { getHealthConnectPermissionStatus, syncHealthConnectDay } from './healthConnect';

export const HEALTH_SYNC_INTERVAL_MS = 30 * 60 * 1000;
export const HEALTH_SYNC_FAILURE_RETRY_MS = 5 * 60 * 1000;
export const HEALTH_SYNC_LOOKBACK_DAYS = 7;

type HealthSyncSkipReason = 'recentSuccess' | 'recentFailure' | 'notConnected';
type HealthSyncRunReason = 'due' | 'forced';

export interface HealthSyncResult {
  status: 'synced' | 'skipped';
  reason: HealthSyncRunReason | HealthSyncSkipReason;
  syncedDateKeys: string[];
}

interface HealthSyncOptions {
  force?: boolean;
  now?: Date;
}

let inFlightSync: Promise<HealthSyncResult> | null = null;

export async function syncHealthConnectIfDue(
  uid: string,
  now = new Date(),
): Promise<HealthSyncResult> {
  const lastSuccessAt = await readTimestamp(getLastSuccessKey(uid));
  if (lastSuccessAt && now.getTime() - lastSuccessAt.getTime() < HEALTH_SYNC_INTERVAL_MS) {
    return {
      status: 'skipped',
      reason: 'recentSuccess',
      syncedDateKeys: [],
    };
  }

  const lastFailureAt = await readTimestamp(getLastFailureKey(uid));
  if (lastFailureAt && now.getTime() - lastFailureAt.getTime() < HEALTH_SYNC_FAILURE_RETRY_MS) {
    return {
      status: 'skipped',
      reason: 'recentFailure',
      syncedDateKeys: [],
    };
  }

  return syncHealthConnectWindow(uid, { now });
}

export function syncHealthConnectWindow(
  uid: string,
  options: HealthSyncOptions = {},
): Promise<HealthSyncResult> {
  if (inFlightSync) {
    return inFlightSync;
  }

  const syncPromise = runHealthConnectWindowSync(uid, options).finally(() => {
    inFlightSync = null;
  });
  inFlightSync = syncPromise;

  return syncPromise;
}

async function runHealthConnectWindowSync(
  uid: string,
  { force = false, now = new Date() }: HealthSyncOptions,
): Promise<HealthSyncResult> {
  const permissionState = await getHealthConnectPermissionStatus();
  if (permissionState.status !== 'connected') {
    return {
      status: 'skipped',
      reason: 'notConnected',
      syncedDateKeys: [],
    };
  }

  const dateKeys = buildHealthSyncDateKeys(now);

  try {
    await Promise.all(dateKeys.map((dateKey) => syncHealthConnectDay(uid, dateKey)));
    await AsyncStorage.setItem(getLastSuccessKey(uid), now.toISOString());
    await AsyncStorage.removeItem(getLastFailureKey(uid));

    return {
      status: 'synced',
      reason: force ? 'forced' : 'due',
      syncedDateKeys: dateKeys,
    };
  } catch (error) {
    await AsyncStorage.setItem(getLastFailureKey(uid), now.toISOString());
    throw error;
  }
}

function buildHealthSyncDateKeys(now: Date): string[] {
  const endDate = new Date(now);

  return Array.from({ length: HEALTH_SYNC_LOOKBACK_DAYS }, (_, index) =>
    format(subDays(endDate, HEALTH_SYNC_LOOKBACK_DAYS - index - 1), 'yyyy-MM-dd'),
  );
}

function getLastSuccessKey(uid: string): string {
  return `gofit:healthSync:lastSuccess:${uid}`;
}

function getLastFailureKey(uid: string): string {
  return `gofit:healthSync:lastFailure:${uid}`;
}

async function readTimestamp(key: string): Promise<Date | null> {
  const value = await AsyncStorage.getItem(key);
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}
