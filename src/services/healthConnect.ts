import { Platform } from 'react-native';
import {
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  readRecords,
  requestPermission,
  revokeAllPermissions,
  SdkAvailabilityStatus,
  type Permission,
  type ReadRecordsOptions,
  type RecordResult,
} from 'react-native-health-connect';
import { saveHealthSample } from './healthSamples';
import type { HealthSampleDoc } from '../types/firestore';

export const HEALTH_CONNECT_PERMISSIONS: Permission[] = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'Weight' },
];

export type HealthConnectPermissionStatus =
  | 'connected'
  | 'notConnected'
  | 'permissionDenied'
  | 'unavailable'
  | 'updateRequired';

export interface HealthConnectPermissionState {
  status: HealthConnectPermissionStatus;
  grantedPermissions: Permission[];
  missingPermissions: Permission[];
}

type StepsRecord = RecordResult<'Steps'>;
type ActiveCaloriesBurnedRecord = RecordResult<'ActiveCaloriesBurned'>;
type SleepSessionRecord = RecordResult<'SleepSession'>;
type WeightRecord = RecordResult<'Weight'>;
type HealthMetricKey = 'steps' | 'activeKcal' | 'sleepMinutes' | 'weightKg';

function isSamePermission(left: Permission, right: Permission): boolean {
  return left.accessType === right.accessType && left.recordType === right.recordType;
}

function filterCorePermissions(permissions: readonly unknown[]): Permission[] {
  return permissions.filter((permission): permission is Permission =>
    HEALTH_CONNECT_PERMISSIONS.some(
      (expected) =>
        typeof permission === 'object' &&
        permission !== null &&
        isSamePermission(permission as Permission, expected),
    ),
  );
}

function getMissingPermissions(grantedPermissions: Permission[]): Permission[] {
  return HEALTH_CONNECT_PERMISSIONS.filter(
    (permission) => !grantedPermissions.some((granted) => isSamePermission(granted, permission)),
  );
}

async function ensureHealthConnectReady(): Promise<HealthConnectPermissionStatus | null> {
  if (Platform.OS !== 'android') {
    return 'unavailable';
  }

  const sdkStatus = await getSdkStatus();
  if (sdkStatus === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
    return 'updateRequired';
  }
  if (sdkStatus !== SdkAvailabilityStatus.SDK_AVAILABLE) {
    return 'unavailable';
  }

  const initialized = await initialize();
  return initialized ? null : 'unavailable';
}

export async function getHealthConnectPermissionStatus(): Promise<HealthConnectPermissionState> {
  const unavailableStatus = await ensureHealthConnectReady();
  if (unavailableStatus) {
    return {
      status: unavailableStatus,
      grantedPermissions: [],
      missingPermissions: HEALTH_CONNECT_PERMISSIONS,
    };
  }

  const grantedPermissions = filterCorePermissions(await getGrantedPermissions());
  const missingPermissions = getMissingPermissions(grantedPermissions);

  return {
    status: missingPermissions.length === 0 ? 'connected' : 'notConnected',
    grantedPermissions,
    missingPermissions,
  };
}

export async function requestHealthConnectPermissions(): Promise<HealthConnectPermissionState> {
  const unavailableStatus = await ensureHealthConnectReady();
  if (unavailableStatus) {
    return {
      status: unavailableStatus,
      grantedPermissions: [],
      missingPermissions: HEALTH_CONNECT_PERMISSIONS,
    };
  }

  const grantedPermissions = filterCorePermissions(
    await requestPermission(HEALTH_CONNECT_PERMISSIONS),
  );
  const missingPermissions = getMissingPermissions(grantedPermissions);

  return {
    status: missingPermissions.length === 0 ? 'connected' : 'permissionDenied',
    grantedPermissions,
    missingPermissions,
  };
}

export async function disconnectHealthConnect(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await revokeAllPermissions();
}

export async function syncHealthConnectDay(uid: string, dateKey: string): Promise<HealthSampleDoc> {
  const permissionState = await getHealthConnectPermissionStatus();
  if (permissionState.status !== 'connected') {
    throw new Error('Health Connect permissions are not granted');
  }

  const { startTime, endTime } = getDateKeyRange(dateKey);
  const readOptions: ReadRecordsOptions = {
    timeRangeFilter: {
      operator: 'between',
      startTime,
      endTime,
    },
  };
  const [steps, activeCalories, sleepSessions, weights] = await Promise.all([
    readRecords('Steps', readOptions),
    readRecords('ActiveCaloriesBurned', readOptions),
    readRecords('SleepSession', readOptions),
    readRecords('Weight', readOptions),
  ]);
  const selectedSteps = selectIncludedRecords(steps.records);
  const selectedActiveCalories = selectIncludedRecords(activeCalories.records);
  const selectedSleepSessions = selectIncludedRecords(sleepSessions.records);
  const selectedWeights = selectIncludedRecords(weights.records);
  const sample: HealthSampleDoc = {
    date: dateKey,
    steps: sumSteps(selectedSteps.records),
    activeKcal: sumActiveCalories(selectedActiveCalories.records),
    sleepMinutes: sumSleepMinutes(selectedSleepSessions.records, startTime, endTime),
    weightKg: getLatestWeightKg(selectedWeights.records),
    source: 'health_connect',
    selectedSourceIds: getUniqueSourceIds([
      ...selectedSteps.selectedSourceIds,
      ...selectedActiveCalories.selectedSourceIds,
      ...selectedSleepSessions.selectedSourceIds,
      ...selectedWeights.selectedSourceIds,
    ]),
    metricSourceSummary: {
      steps: toMetricSourceSummary(selectedSteps),
      activeKcal: toMetricSourceSummary(selectedActiveCalories),
      sleepMinutes: toMetricSourceSummary(selectedSleepSessions),
      weightKg: toMetricSourceSummary(selectedWeights),
    },
    syncedAt: new Date().toISOString(),
  };

  return saveHealthSample(uid, sample);
}

function selectIncludedRecords<T extends { metadata?: unknown }>(
  records: T[],
): {
  records: T[];
  selectedSourceIds: string[];
  usedFallback: boolean;
} {
  return {
    records,
    selectedSourceIds: getUniqueSourceIds(records.map(getDataOrigin)),
    usedFallback: false,
  };
}

function toMetricSourceSummary(selection: {
  selectedSourceIds: string[];
  usedFallback: boolean;
}): NonNullable<HealthSampleDoc['metricSourceSummary']>[HealthMetricKey] {
  return {
    selectedSourceIds: selection.selectedSourceIds,
    usedFallback: selection.usedFallback,
  };
}

function getDataOrigin(record: { metadata?: unknown }): string | null {
  const metadata = record.metadata;
  if (!metadata || typeof metadata !== 'object' || !('dataOrigin' in metadata)) {
    return null;
  }

  const dataOrigin = (metadata as { dataOrigin?: unknown }).dataOrigin;
  if (typeof dataOrigin === 'string') {
    return dataOrigin;
  }
  if (
    dataOrigin &&
    typeof dataOrigin === 'object' &&
    'packageName' in dataOrigin &&
    typeof (dataOrigin as { packageName?: unknown }).packageName === 'string'
  ) {
    return (dataOrigin as { packageName: string }).packageName;
  }

  return null;
}

function getUniqueSourceIds(sourceIds: readonly (string | null)[]): string[] {
  return [...new Set(sourceIds.filter((sourceId): sourceId is string => Boolean(sourceId)))];
}

function getDateKeyRange(dateKey: string): { startTime: string; endTime: string } {
  const [year, month, day] = dateKey.split('-').map(Number);
  const start = new Date(year, month - 1, day);
  const end = new Date(year, month - 1, day + 1);

  return {
    startTime: start.toISOString(),
    endTime: end.toISOString(),
  };
}

function sumSteps(records: StepsRecord[]): number {
  return records.reduce((total, record) => total + normalizePositiveNumber(record.count), 0);
}

function sumActiveCalories(records: ActiveCaloriesBurnedRecord[]): number {
  return Math.round(
    records.reduce((total, record) => total + normalizeEnergyKilocalories(record.energy), 0),
  );
}

function sumSleepMinutes(
  records: SleepSessionRecord[],
  startTime: string,
  endTime: string,
): number {
  const dayStartMs = new Date(startTime).getTime();
  const dayEndMs = new Date(endTime).getTime();
  const totalMs = records.reduce((total, record) => {
    const recordStartMs = new Date(record.startTime).getTime();
    const recordEndMs = new Date(record.endTime).getTime();
    if (!Number.isFinite(recordStartMs) || !Number.isFinite(recordEndMs)) {
      return total;
    }

    const overlapStartMs = Math.max(dayStartMs, recordStartMs);
    const overlapEndMs = Math.min(dayEndMs, recordEndMs);
    return total + Math.max(overlapEndMs - overlapStartMs, 0);
  }, 0);

  return Math.round(totalMs / 60000);
}

function getLatestWeightKg(records: WeightRecord[]): number | null {
  const latest = records
    .filter((record) => typeof record.time === 'string')
    .sort((left, right) => left.time.localeCompare(right.time))
    .at(-1);
  const kilograms = latest?.weight.inKilograms;

  return typeof kilograms === 'number' && Number.isFinite(kilograms) && kilograms > 0
    ? Math.round(kilograms * 10) / 10
    : null;
}

function normalizeEnergyKilocalories(
  energy: ActiveCaloriesBurnedRecord['energy'] | { value?: number; unit?: string },
): number {
  if ('inKilocalories' in energy && Number.isFinite(energy.inKilocalories)) {
    return energy.inKilocalories;
  }
  if ('inCalories' in energy && Number.isFinite(energy.inCalories)) {
    return energy.inCalories / 1000;
  }
  if ('value' in energy && energy.unit === 'kilocalories' && Number.isFinite(energy.value)) {
    return energy.value ?? 0;
  }
  if ('value' in energy && energy.unit === 'calories' && Number.isFinite(energy.value)) {
    return (energy.value ?? 0) / 1000;
  }

  return 0;
}

function normalizePositiveNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}
