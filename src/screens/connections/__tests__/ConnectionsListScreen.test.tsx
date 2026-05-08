import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { ConnectionsListScreen } from '../ConnectionsListScreen';

const mockDisconnectHealthConnect = jest.fn();
const mockGetHealthConnectPermissionStatus = jest.fn();
const mockRequestHealthConnectPermissions = jest.fn();
const mockSyncHealthConnectDay = jest.fn();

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
    syncHealthConnectDay: (...args: unknown[]) => mockSyncHealthConnectDay(...args),
  }),
  { virtual: true },
);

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
    mockSyncHealthConnectDay.mockResolvedValue({
      date: '2026-05-07',
      steps: 8421,
      activeKcal: 389,
      sleepMinutes: 465,
      weightKg: 82.1,
      source: 'health_connect',
      syncedAt: '2026-05-07T12:00:00.000Z',
    });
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
    expect(mockSyncHealthConnectDay).toHaveBeenCalledWith('uid-1', expect.any(String));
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
    expect(mockSyncHealthConnectDay).not.toHaveBeenCalled();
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
});
