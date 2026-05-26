import { Platform } from 'react-native';
import {
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  readRecords,
  requestPermission,
  revokeAllPermissions,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';
import {
  HEALTH_CONNECT_PERMISSIONS,
  disconnectHealthConnect,
  getHealthConnectPermissionStatus,
  requestHealthConnectPermissions,
  syncHealthConnectDay,
} from '../healthConnect';
import { saveHealthSample } from '../healthSamples';

jest.mock(
  'react-native-health-connect',
  () => ({
    getGrantedPermissions: jest.fn(),
    getSdkStatus: jest.fn(),
    initialize: jest.fn(),
    readRecords: jest.fn(),
    requestPermission: jest.fn(),
    revokeAllPermissions: jest.fn(),
    SdkAvailabilityStatus: {
      SDK_AVAILABLE: 3,
      SDK_UNAVAILABLE: 1,
      SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
    },
  }),
  { virtual: true },
);

jest.mock('../healthSamples', () => ({
  saveHealthSample: jest.fn(async (_uid, sample) => sample),
}));

const mockGetSdkStatus = getSdkStatus as jest.Mock;
const mockInitialize = initialize as jest.Mock;
const mockGetGrantedPermissions = getGrantedPermissions as jest.Mock;
const mockRequestPermission = requestPermission as jest.Mock;
const mockReadRecords = readRecords as jest.Mock;
const mockRevokeAllPermissions = revokeAllPermissions as jest.Mock;
const mockSaveHealthSample = saveHealthSample as jest.Mock;

function setPlatform(os: 'android' | 'ios') {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    get: () => os,
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  setPlatform('android');
  mockGetSdkStatus.mockResolvedValue(SdkAvailabilityStatus.SDK_AVAILABLE);
  mockInitialize.mockResolvedValue(true);
  mockGetGrantedPermissions.mockResolvedValue([]);
  mockRequestPermission.mockResolvedValue([]);
  mockReadRecords.mockResolvedValue({ records: [] });
  mockRevokeAllPermissions.mockResolvedValue(undefined);
  mockSaveHealthSample.mockImplementation(async (_uid, sample) => sample);
});

describe('healthConnect', () => {
  it('requests only read permissions for core Health Connect metrics', () => {
    expect(HEALTH_CONNECT_PERMISSIONS).toEqual([
      { accessType: 'read', recordType: 'Steps' },
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
      { accessType: 'read', recordType: 'SleepSession' },
      { accessType: 'read', recordType: 'Weight' },
    ]);
  });

  it('reports unavailable outside Android without touching native Health Connect', async () => {
    setPlatform('ios');

    await expect(getHealthConnectPermissionStatus()).resolves.toEqual({
      status: 'unavailable',
      grantedPermissions: [],
      missingPermissions: HEALTH_CONNECT_PERMISSIONS,
    });
    expect(mockGetSdkStatus).not.toHaveBeenCalled();
  });

  it('reports connected only when all core permissions are already granted', async () => {
    mockGetGrantedPermissions.mockResolvedValueOnce(HEALTH_CONNECT_PERMISSIONS);

    await expect(getHealthConnectPermissionStatus()).resolves.toEqual({
      status: 'connected',
      grantedPermissions: HEALTH_CONNECT_PERMISSIONS,
      missingPermissions: [],
    });
  });

  it('requests missing permissions and returns permissionDenied when the grant is partial', async () => {
    mockGetGrantedPermissions.mockResolvedValueOnce([]);
    mockRequestPermission.mockResolvedValueOnce([
      { accessType: 'read', recordType: 'Steps' },
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
    ]);

    await expect(requestHealthConnectPermissions()).resolves.toEqual({
      status: 'permissionDenied',
      grantedPermissions: [
        { accessType: 'read', recordType: 'Steps' },
        { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
      ],
      missingPermissions: [
        { accessType: 'read', recordType: 'SleepSession' },
        { accessType: 'read', recordType: 'Weight' },
      ],
    });
    expect(mockRequestPermission).toHaveBeenCalledWith(HEALTH_CONNECT_PERMISSIONS);
  });

  it('syncs a day of Health Connect records into one normalized saved sample', async () => {
    mockGetGrantedPermissions.mockResolvedValueOnce(HEALTH_CONNECT_PERMISSIONS);
    mockReadRecords.mockImplementation(async (recordType: string) => {
      if (recordType === 'Steps') {
        return { records: [{ count: 1200 }, { count: 2300 }] };
      }
      if (recordType === 'ActiveCaloriesBurned') {
        return {
          records: [{ energy: { inKilocalories: 125.4 } }, { energy: { inCalories: 50600 } }],
        };
      }
      if (recordType === 'SleepSession') {
        return {
          records: [
            {
              startTime: '2026-05-07T00:00:00.000Z',
              endTime: '2026-05-07T07:45:00.000Z',
            },
          ],
        };
      }
      if (recordType === 'Weight') {
        return {
          records: [
            { time: '2026-05-07T05:00:00.000Z', weight: { inKilograms: 82.26 } },
            { time: '2026-05-07T20:00:00.000Z', weight: { inKilograms: 82.04 } },
          ],
        };
      }
      return { records: [] };
    });

    await expect(syncHealthConnectDay('uid-1', '2026-05-07')).resolves.toEqual(
      expect.objectContaining({
        date: '2026-05-07',
        steps: 3500,
        activeKcal: 176,
        sleepMinutes: 465,
        weightKg: 82,
        source: 'health_connect',
        syncedAt: expect.any(String),
      }),
    );
    expect(mockSaveHealthSample).toHaveBeenCalledWith(
      'uid-1',
      expect.objectContaining({
        date: '2026-05-07',
        steps: 3500,
        activeKcal: 176,
        sleepMinutes: 465,
        weightKg: 82,
        source: 'health_connect',
      }),
    );
    expect(mockReadRecords).toHaveBeenCalledWith('Steps', expect.any(Object));
    expect(mockReadRecords).toHaveBeenCalledWith('ActiveCaloriesBurned', expect.any(Object));
    expect(mockReadRecords).toHaveBeenCalledWith('SleepSession', expect.any(Object));
    expect(mockReadRecords).toHaveBeenCalledWith('Weight', expect.any(Object));
  });

  it('sums all Health Connect records for each metric and records included source metadata', async () => {
    mockGetGrantedPermissions.mockResolvedValueOnce(HEALTH_CONNECT_PERMISSIONS);
    mockReadRecords.mockImplementation(async (recordType: string) => {
      if (recordType === 'Steps') {
        return {
          records: [
            { count: 4000, metadata: { dataOrigin: 'com.fitbit.FitbitMobile' } },
            { count: 1200, metadata: { dataOrigin: 'com.google.android.apps.fitness' } },
          ],
        };
      }
      if (recordType === 'ActiveCaloriesBurned') {
        return {
          records: [
            {
              energy: { inKilocalories: 225 },
              metadata: { dataOrigin: 'com.google.android.apps.fitness' },
            },
            {
              energy: { inKilocalories: 700 },
              metadata: { dataOrigin: 'com.samsung.android.app.health' },
            },
          ],
        };
      }
      if (recordType === 'SleepSession') {
        return { records: [] };
      }
      if (recordType === 'Weight') {
        return { records: [] };
      }
      return { records: [] };
    });

    await expect(syncHealthConnectDay('uid-1', '2026-05-07')).resolves.toEqual(
      expect.objectContaining({
        steps: 5200,
        activeKcal: 925,
        selectedSourceIds: [
          'com.fitbit.FitbitMobile',
          'com.google.android.apps.fitness',
          'com.samsung.android.app.health',
        ],
        metricSourceSummary: expect.objectContaining({
          steps: {
            selectedSourceIds: ['com.fitbit.FitbitMobile', 'com.google.android.apps.fitness'],
            usedFallback: false,
          },
          activeKcal: {
            selectedSourceIds: [
              'com.google.android.apps.fitness',
              'com.samsung.android.app.health',
            ],
            usedFallback: false,
          },
        }),
      }),
    );
  });

  it('revokes Health Connect permissions on disconnect', async () => {
    await disconnectHealthConnect();

    expect(mockRevokeAllPermissions).toHaveBeenCalledTimes(1);
  });
});
