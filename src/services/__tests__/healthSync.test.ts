import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  HEALTH_SYNC_FAILURE_RETRY_MS,
  HEALTH_SYNC_INTERVAL_MS,
  HEALTH_SYNC_LOOKBACK_DAYS,
  syncHealthConnectIfDue,
  syncHealthConnectWindow,
} from '../healthSync';
import { getHealthConnectPermissionStatus, syncHealthConnectDay } from '../healthConnect';

jest.mock('../healthConnect', () => ({
  getHealthConnectPermissionStatus: jest.fn(),
  syncHealthConnectDay: jest.fn(),
}));

const mockGetHealthConnectPermissionStatus = getHealthConnectPermissionStatus as jest.Mock;
const mockSyncHealthConnectDay = syncHealthConnectDay as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockGetHealthConnectPermissionStatus.mockResolvedValue({
    status: 'connected',
    grantedPermissions: [],
    missingPermissions: [],
  });
  mockSyncHealthConnectDay.mockResolvedValue({ source: 'health_connect' });
});

describe('healthSync', () => {
  it('does nothing when Health Connect is not connected', async () => {
    mockGetHealthConnectPermissionStatus.mockResolvedValueOnce({
      status: 'notConnected',
      grantedPermissions: [],
      missingPermissions: [],
    });

    await expect(
      syncHealthConnectIfDue('uid-1', new Date('2026-05-15T12:00:00.000Z')),
    ).resolves.toEqual({
      status: 'skipped',
      reason: 'notConnected',
      syncedDateKeys: [],
    });

    expect(mockSyncHealthConnectDay).not.toHaveBeenCalled();
  });

  it('syncs the rolling lookback window when no successful sync exists', async () => {
    await expect(
      syncHealthConnectIfDue('uid-1', new Date('2026-05-15T12:00:00.000Z')),
    ).resolves.toEqual({
      status: 'synced',
      reason: 'due',
      syncedDateKeys: [
        '2026-05-09',
        '2026-05-10',
        '2026-05-11',
        '2026-05-12',
        '2026-05-13',
        '2026-05-14',
        '2026-05-15',
      ],
    });

    expect(mockSyncHealthConnectDay).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
    expect(mockSyncHealthConnectDay).toHaveBeenNthCalledWith(1, 'uid-1', '2026-05-09');
    expect(mockSyncHealthConnectDay).toHaveBeenNthCalledWith(7, 'uid-1', '2026-05-15');
  });

  it('skips sync when the last success is less than 30 minutes old', async () => {
    await AsyncStorage.setItem('gofit:healthSync:lastSuccess:uid-1', '2026-05-15T11:45:00.000Z');

    await expect(
      syncHealthConnectIfDue('uid-1', new Date('2026-05-15T12:00:00.000Z')),
    ).resolves.toEqual({
      status: 'skipped',
      reason: 'recentSuccess',
      syncedDateKeys: [],
    });

    expect(mockGetHealthConnectPermissionStatus).not.toHaveBeenCalled();
    expect(mockSyncHealthConnectDay).not.toHaveBeenCalled();
  });

  it('runs again after 30 minutes have elapsed', async () => {
    await AsyncStorage.setItem(
      'gofit:healthSync:lastSuccess:uid-1',
      new Date(
        new Date('2026-05-15T12:00:00.000Z').getTime() - HEALTH_SYNC_INTERVAL_MS,
      ).toISOString(),
    );

    await expect(
      syncHealthConnectIfDue('uid-1', new Date('2026-05-15T12:00:00.000Z')),
    ).resolves.toMatchObject({
      status: 'synced',
      reason: 'due',
    });

    expect(mockSyncHealthConnectDay).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
  });

  it('throttles repeated failures for a short retry delay', async () => {
    await AsyncStorage.setItem('gofit:healthSync:lastFailure:uid-1', '2026-05-15T11:57:00.000Z');

    await expect(
      syncHealthConnectIfDue('uid-1', new Date('2026-05-15T12:00:00.000Z')),
    ).resolves.toEqual({
      status: 'skipped',
      reason: 'recentFailure',
      syncedDateKeys: [],
    });

    expect(mockSyncHealthConnectDay).not.toHaveBeenCalled();

    await expect(
      syncHealthConnectIfDue(
        'uid-1',
        new Date(new Date('2026-05-15T11:57:00.000Z').getTime() + HEALTH_SYNC_FAILURE_RETRY_MS),
      ),
    ).resolves.toMatchObject({
      status: 'synced',
      reason: 'due',
    });
  });

  it('does not start a second sync while one is already in flight', async () => {
    mockSyncHealthConnectDay.mockImplementation(
      async () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ source: 'health_connect' }), 10);
        }),
    );

    const firstSync = syncHealthConnectIfDue('uid-1', new Date('2026-05-15T12:00:00.000Z'));
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    const secondSync = syncHealthConnectIfDue('uid-1', new Date('2026-05-15T12:00:01.000Z'));

    await expect(Promise.all([firstSync, secondSync])).resolves.toEqual([
      expect.objectContaining({ status: 'synced' }),
      expect.objectContaining({ status: 'synced' }),
    ]);
    expect(mockGetHealthConnectPermissionStatus).toHaveBeenCalledTimes(1);
    expect(mockSyncHealthConnectDay).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
  });

  it('force syncs the window even when a recent success exists', async () => {
    await AsyncStorage.setItem('gofit:healthSync:lastSuccess:uid-1', '2026-05-15T11:59:00.000Z');

    await expect(
      syncHealthConnectWindow('uid-1', {
        force: true,
        now: new Date('2026-05-15T12:00:00.000Z'),
      }),
    ).resolves.toMatchObject({
      status: 'synced',
      reason: 'forced',
    });

    expect(mockSyncHealthConnectDay).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
  });
});
