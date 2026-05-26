import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { ReminderSettingsScreen } from '../ReminderSettingsScreen';
import { useAuthStore } from '../../../store/authStore';
import {
  getLocalReminderSettings,
  updateLocalWaterReminderSettings,
  updateLocalWeightReminderSettings,
  type LocalReminderSettings,
} from '../../../services/localReminderSettings';
import {
  requestReminderPermissionAsync,
  syncWaterReminderScheduleAsync,
} from '../../../services/notifications';
import {
  cancelWeightReminderAsync,
  scheduleWeeklyWeightReminderAsync,
} from '../../../services/weightReminders';
import type { UserSettingsDoc } from '../../../types/firestore';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('../../../services/notifications', () => ({
  requestReminderPermissionAsync: jest.fn(async () => true),
  syncWaterReminderScheduleAsync: jest.fn(async () => 0),
}));

jest.mock('../../../services/localReminderSettings', () => ({
  buildDefaultLocalReminderSettings: jest.fn(() => ({
    water: {
      enabled: false,
      startTime: '08:00',
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    weight: {
      enabled: false,
      weekday: 2,
      hour: 9,
      minute: 0,
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
  })),
  getLocalReminderSettings: jest.fn(),
  updateLocalWaterReminderSettings: jest.fn(),
  updateLocalWeightReminderSettings: jest.fn(),
}));

jest.mock('../../../services/weightReminders', () => ({
  cancelWeightReminderAsync: jest.fn(),
  getWeightReminderWeekday: jest.fn((weekStart) => (weekStart === 'sunday' ? 1 : 2)),
  scheduleWeeklyWeightReminderAsync: jest.fn(async () => true),
}));

const mockCancelWeightReminderAsync = cancelWeightReminderAsync as jest.Mock;
const mockGetLocalReminderSettings = getLocalReminderSettings as jest.Mock;
const mockRequestReminderPermissionAsync = requestReminderPermissionAsync as jest.Mock;
const mockSyncWaterReminderScheduleAsync = syncWaterReminderScheduleAsync as jest.Mock;
const mockUpdateLocalWaterReminderSettings = updateLocalWaterReminderSettings as jest.Mock;
const mockUpdateLocalWeightReminderSettings = updateLocalWeightReminderSettings as jest.Mock;

function createSettings(overrides: Partial<UserSettingsDoc> = {}): UserSettingsDoc {
  return {
    theme: 'system',
    language: 'en',
    weekStart: 'sunday',
    updatedAt: '2026-04-19T12:00:00.000Z',
    ...overrides,
  };
}

function createLocalReminderSettings(
  overrides: Partial<LocalReminderSettings> = {},
): LocalReminderSettings {
  return {
    water: {
      enabled: false,
      startTime: '08:00',
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
      updatedAt: '2026-04-19T12:00:00.000Z',
    },
    weight: {
      enabled: false,
      weekday: 2,
      hour: 9,
      minute: 0,
      updatedAt: '2026-04-19T12:00:00.000Z',
    },
    ...overrides,
  };
}

function renderScreen(settings: UserSettingsDoc = createSettings()) {
  act(() => {
    useAuthStore.setState({
      user: { uid: 'user-1' } as never,
      settings,
      isHydrating: false,
    });
  });

  return render(
    <ThemeProvider>
      <ReminderSettingsScreen />
    </ThemeProvider>,
  );
}

async function renderLoadedScreen(
  localSettings: LocalReminderSettings = createLocalReminderSettings(),
) {
  mockGetLocalReminderSettings.mockResolvedValue(localSettings);
  const screen = renderScreen();
  await waitFor(() => expect(mockGetLocalReminderSettings).toHaveBeenCalledWith('user-1'));
  return screen;
}

describe('ReminderSettingsScreen', () => {
  beforeEach(() => {
    mockRequestReminderPermissionAsync.mockResolvedValue(true);
    mockSyncWaterReminderScheduleAsync.mockResolvedValue(4);
    mockUpdateLocalWaterReminderSettings.mockImplementation(async (_uid, update) =>
      createLocalReminderSettings({
        water: {
          ...createLocalReminderSettings().water,
          ...update,
          quietHours: {
            ...createLocalReminderSettings().water.quietHours,
            ...update.quietHours,
          },
        },
      }),
    );
    mockUpdateLocalWeightReminderSettings.mockImplementation(async (_uid, update) =>
      createLocalReminderSettings({
        weight: {
          ...createLocalReminderSettings().weight,
          ...update,
        },
      }),
    );
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
    });
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('shows reminder switches and does not render a Save button', async () => {
    const screen = await renderLoadedScreen();

    expect(screen.getByText('Water reminder')).toBeTruthy();
    expect(screen.getByText('Weight reminder')).toBeTruthy();
    expect(screen.queryByText('Save')).toBeNull();
  });

  it('turns water reminders on immediately and schedules from local reminder settings', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    const screen = await renderLoadedScreen();

    await act(async () => {
      fireEvent(screen.getByLabelText('Water reminder'), 'valueChange', true);
    });

    expect(mockRequestReminderPermissionAsync).toHaveBeenCalled();
    expect(mockUpdateLocalWaterReminderSettings).toHaveBeenCalledWith('user-1', {
      enabled: true,
      startTime: '08:00',
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
    });
    expect(mockSyncWaterReminderScheduleAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
        startTime: '08:00',
        intervalMinutes: 120,
      }),
    );
    expect(screen.getByText('Scheduled the next 4 water reminders on this device.')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('reschedules water reminders immediately when enabled frequency changes', async () => {
    const screen = await renderLoadedScreen(
      createLocalReminderSettings({
        water: {
          ...createLocalReminderSettings().water,
          enabled: true,
        },
      }),
    );
    mockUpdateLocalWaterReminderSettings.mockResolvedValueOnce(
      createLocalReminderSettings({
        water: {
          ...createLocalReminderSettings().water,
          enabled: true,
          intervalMinutes: 30,
        },
      }),
    );

    await act(async () => {
      fireEvent.press(screen.getByText('Every 30 min'));
    });

    expect(mockUpdateLocalWaterReminderSettings).toHaveBeenCalledWith('user-1', {
      intervalMinutes: 30,
    });
    expect(mockSyncWaterReminderScheduleAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
        intervalMinutes: 30,
      }),
    );
  });

  it('does not overwrite or reschedule when a committed water time is invalid', async () => {
    const screen = await renderLoadedScreen(
      createLocalReminderSettings({
        water: {
          ...createLocalReminderSettings().water,
          enabled: true,
        },
      }),
    );
    mockUpdateLocalWaterReminderSettings.mockClear();
    mockSyncWaterReminderScheduleAsync.mockClear();

    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Start time'), '99:99');
      fireEvent(screen.getByLabelText('Start time'), 'blur');
    });

    await waitFor(() => expect(screen.getByText('Enter time as HH:MM.')).toBeTruthy());
    expect(mockUpdateLocalWaterReminderSettings).not.toHaveBeenCalled();
    expect(mockSyncWaterReminderScheduleAsync).not.toHaveBeenCalled();
  });

  it('saves and schedules the weight reminder locally when toggled', async () => {
    const screen = await renderLoadedScreen();

    await act(async () => {
      fireEvent(screen.getByLabelText('Weight reminder'), 'valueChange', true);
    });

    expect(scheduleWeeklyWeightReminderAsync).toHaveBeenCalledWith('sunday');
    expect(mockUpdateLocalWeightReminderSettings).toHaveBeenCalledWith('user-1', {
      enabled: true,
      weekday: 1,
      hour: 9,
      minute: 0,
    });
    expect(screen.getByText('Weekly weigh-in reminder is on.')).toBeTruthy();

    await act(async () => {
      fireEvent(screen.getByLabelText('Weight reminder'), 'valueChange', false);
    });

    expect(mockCancelWeightReminderAsync).toHaveBeenCalled();
    expect(mockUpdateLocalWeightReminderSettings).toHaveBeenCalledWith('user-1', {
      enabled: false,
    });
    expect(screen.getByText('Weekly weigh-in reminder is off.')).toBeTruthy();
  });
});
