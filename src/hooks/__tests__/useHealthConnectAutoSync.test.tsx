import React from 'react';
import { AppState, Text } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import { useHealthConnectAutoSync } from '../useHealthConnectAutoSync';
import { syncHealthConnectIfDue } from '../../services/healthSync';

jest.mock('../../services/healthSync', () => ({
  HEALTH_SYNC_INTERVAL_MS: 30 * 60 * 1000,
  syncHealthConnectIfDue: jest.fn(),
}));

const mockSyncHealthConnectIfDue = syncHealthConnectIfDue as jest.Mock;
const removeAppStateListener = jest.fn();
let appStateHandler: ((state: string) => void) | null = null;

function AutoSyncProbe({ uid }: { uid: string | null }) {
  useHealthConnectAutoSync(uid);
  return <Text>{uid ?? 'signed-out'}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockSyncHealthConnectIfDue.mockResolvedValue({
    status: 'skipped',
    reason: 'recentSuccess',
    syncedDateKeys: [],
  });
  appStateHandler = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
    appStateHandler = handler as (state: string) => void;
    return { remove: removeAppStateListener };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useHealthConnectAutoSync', () => {
  it('runs due sync for a signed-in user', async () => {
    render(<AutoSyncProbe uid="uid-1" />);

    await waitFor(() => {
      expect(mockSyncHealthConnectIfDue).toHaveBeenCalledWith('uid-1');
    });
  });

  it('runs again when the app becomes active and on the 30-minute interval', async () => {
    render(<AutoSyncProbe uid="uid-1" />);
    await waitFor(() => expect(mockSyncHealthConnectIfDue).toHaveBeenCalledTimes(1));

    appStateHandler?.('background');
    appStateHandler?.('active');
    await waitFor(() => expect(mockSyncHealthConnectIfDue).toHaveBeenCalledTimes(2));

    jest.advanceTimersByTime(30 * 60 * 1000);
    await waitFor(() => expect(mockSyncHealthConnectIfDue).toHaveBeenCalledTimes(3));
  });

  it('cleans up interval and listener on sign-out', async () => {
    const { rerender, unmount } = render(<AutoSyncProbe uid="uid-1" />);
    await waitFor(() => expect(mockSyncHealthConnectIfDue).toHaveBeenCalledTimes(1));

    rerender(<AutoSyncProbe uid={null} />);
    jest.advanceTimersByTime(30 * 60 * 1000);

    expect(removeAppStateListener).toHaveBeenCalledTimes(1);
    expect(mockSyncHealthConnectIfDue).toHaveBeenCalledTimes(1);

    unmount();
  });
});
