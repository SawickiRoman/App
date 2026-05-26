import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { ConnectionsListScreen } from '../ConnectionsListScreen';

const mockDisconnectHealthConnect = jest.fn();
const mockGetHealthConnectPermissionStatus = jest.fn();
const mockRequestHealthConnectPermissions = jest.fn();
const mockSubscribeToHealthSample = jest.fn();
const mockSyncHealthConnectWindow = jest.fn();

jest.mock('../../../store/authStore', () => ({
  useAuthStore: (selector: (state: { user: { uid: string } }) => unknown) =>
    selector({ user: { uid: 'uid-1' } }),
}));

jest.mock(
  '../../../services/healthConnect',
  () => ({
    disconnectHealthConnect: (...args: unknown[]) => mockDisconnectHealthConnect(...args),
    getHealthConnectPermissionStatus: (...args: unknown[]) =>
      mockGetHealthConnectPermissionStatus(...args),
    requestHealthConnectPermissions: (...args: unknown[]) =>
      mockRequestHealthConnectPermissions(...args),
  }),
  { virtual: true },
);

jest.mock('../../../services/healthSamples', () => ({
  subscribeToHealthSample: (...args: unknown[]) => mockSubscribeToHealthSample(...args),
}));

jest.mock('../../../services/healthSync', () => ({
  syncHealthConnectWindow: (...args: unknown[]) => mockSyncHealthConnectWindow(...args),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

describe('ConnectionsListScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetHealthConnectPermissionStatus.mockResolvedValue({
      status: 'notConnected',
      grantedPermissions: [],
      missingPermissions: [],
    });
    mockRequestHealthConnectPermissions.mockResolvedValue({
      status: 'connected',
      grantedPermissions: [],
      missingPermissions: [],
    });
    mockSyncHealthConnectWindow.mockImplementation(async () => {
      mockSubscribeToHealthSample.mock.calls.at(-1)?.[2]?.({
        date: '2026-05-07',
        steps: 8421,
        activeKcal: 389,
        sleepMinutes: 465,
        weightKg: 82.1,
        source: 'health_connect',
        syncedAt: '2026-05-07T12:00:00.000Z',
      });
      return {
        status: 'synced',
        reason: 'forced',
        syncedDateKeys: [],
      };
    });
    mockSubscribeToHealthSample.mockReturnValue(jest.fn());
  });

  it('shows Health Connect as the Android health provider', async () => {
    render(
      <ThemeProvider>
        <ConnectionsListScreen />
      </ThemeProvider>,
    );

    await waitFor(() => expect(screen.getByText('Health Connect')).toBeTruthy());
    expect(screen.getByText('Connect Android health apps through Health Connect.')).toBeTruthy();
    expect(screen.getByText('Not connected')).toBeTruthy();
    expect(screen.getByText('Steps')).toBeTruthy();
    expect(screen.getByText('Active calories')).toBeTruthy();
    expect(screen.getByText('Sleep')).toBeTruthy();
    expect(screen.getByText('Weight')).toBeTruthy();
  });

  it('requests permissions and syncs today into the metrics grid', async () => {
    render(
      <ThemeProvider>
        <ConnectionsListScreen />
      </ThemeProvider>,
    );

    fireEvent.press(await screen.findByText('Connect Health Connect'));

    await waitFor(() => expect(screen.getByText('8,421')).toBeTruthy());
    expect(screen.getByText('389 kcal')).toBeTruthy();
    expect(screen.getByText('7h 45m')).toBeTruthy();
    expect(screen.getByText('82.1 kg')).toBeTruthy();
    expect(mockRequestHealthConnectPermissions).toHaveBeenCalledTimes(1);
    expect(mockSyncHealthConnectWindow).toHaveBeenCalledWith('uid-1', { force: true });
  });

  it('shows permission denied when Health Connect grants only part of the request', async () => {
    mockRequestHealthConnectPermissions.mockResolvedValueOnce({
      status: 'permissionDenied',
      grantedPermissions: [],
      missingPermissions: [],
    });

    render(
      <ThemeProvider>
        <ConnectionsListScreen />
      </ThemeProvider>,
    );

    fireEvent.press(await screen.findByText('Connect Health Connect'));

    await waitFor(() =>
      expect(
        screen.getByText('Health Connect permissions were not granted for all requested data.'),
      ).toBeTruthy(),
    );
    expect(mockSyncHealthConnectWindow).not.toHaveBeenCalled();
  });

  it('shows unavailable state instead of requesting permissions when Health Connect is missing', async () => {
    mockGetHealthConnectPermissionStatus.mockResolvedValueOnce({
      status: 'unavailable',
      grantedPermissions: [],
      missingPermissions: [],
    });

    render(
      <ThemeProvider>
        <ConnectionsListScreen />
      </ThemeProvider>,
    );

    fireEvent.press(await screen.findByText('Connect Health Connect'));

    expect(mockRequestHealthConnectPermissions).not.toHaveBeenCalled();
    expect(
      screen.getByText('Health Connect is not available on this Android device.'),
    ).toBeTruthy();
  });

  it('hydrates saved health metrics when Health Connect is already connected', async () => {
    mockGetHealthConnectPermissionStatus.mockResolvedValueOnce({
      status: 'connected',
      grantedPermissions: [],
      missingPermissions: [],
    });
    mockSubscribeToHealthSample.mockImplementation((_uid, _dateKey, onChange) => {
      onChange({
        date: '2026-05-07',
        steps: 5012,
        activeKcal: 244,
        sleepMinutes: 420,
        weightKg: 81.8,
        source: 'health_connect',
        syncedAt: '2026-05-07T07:30:00.000Z',
      });
      return jest.fn();
    });

    render(
      <ThemeProvider>
        <ConnectionsListScreen />
      </ThemeProvider>,
    );

    await waitFor(() => expect(screen.getByText('Connected')).toBeTruthy());
    expect(screen.getByText('5,012')).toBeTruthy();
    expect(screen.getByText('244 kcal')).toBeTruthy();
    expect(screen.getByText('7h')).toBeTruthy();
    expect(screen.getByText('81.8 kg')).toBeTruthy();
  });

  it('does not ask the user to reconnect when Health Connect is already connected', async () => {
    mockGetHealthConnectPermissionStatus.mockResolvedValueOnce({
      status: 'connected',
      grantedPermissions: [],
      missingPermissions: [],
    });

    render(
      <ThemeProvider>
        <ConnectionsListScreen />
      </ThemeProvider>,
    );

    await waitFor(() => expect(screen.getByText('Connected')).toBeTruthy());
    expect(screen.queryByText('Reconnect Health Connect')).toBeNull();
    expect(screen.getByText('Sync today')).toBeTruthy();
  });

  it('force syncs the rolling window from the manual sync button when already connected', async () => {
    mockGetHealthConnectPermissionStatus.mockResolvedValueOnce({
      status: 'connected',
      grantedPermissions: [],
      missingPermissions: [],
    });

    render(
      <ThemeProvider>
        <ConnectionsListScreen />
      </ThemeProvider>,
    );

    fireEvent.press(await screen.findByText('Sync today'));

    await waitFor(() => {
      expect(mockSyncHealthConnectWindow).toHaveBeenCalledWith('uid-1', { force: true });
    });
    expect(mockRequestHealthConnectPermissions).not.toHaveBeenCalled();
  });
});
