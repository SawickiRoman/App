import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { ReminderSettingsScreen } from '../ReminderSettingsScreen';
import { useAuthStore } from '../../../store/authStore';
import {
  cancelWeightReminderAsync,
  scheduleWeeklyWeightReminderAsync,
} from '../../../services/weightReminders';
import {
  requestReminderPermissionAsync,
  syncWaterReminderScheduleAsync,
} from '../../../services/notifications';
import { updateUserSettings } from '../../../services/settings';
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

jest.mock('../../../services/settings', () => ({
  updateUserSettings: jest.fn(),
}));

jest.mock('../../../services/weightReminders', () => ({
  cancelWeightReminderAsync: jest.fn(),
  isWeightReminderEnabledAsync: jest.fn(async () => false),
  scheduleWeeklyWeightReminderAsync: jest.fn(async () => true),
}));

const mockCancelWeightReminderAsync = cancelWeightReminderAsync as jest.Mock;
const mockRequestReminderPermissionAsync = requestReminderPermissionAsync as jest.Mock;
const mockSyncWaterReminderScheduleAsync = syncWaterReminderScheduleAsync as jest.Mock;
const mockUpdateUserSettings = updateUserSettings as jest.Mock;

function createSettings(overrides: Partial<UserSettingsDoc> = {}): UserSettingsDoc {
  return {
    theme: 'system',
    language: 'en',
    weekStart: 'sunday',
    reminders: {
      enabled: false,
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
    },
    updatedAt: '2026-04-19T12:00:00.000Z',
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

async function settleAsyncState() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('ReminderSettingsScreen', () => {
  beforeEach(() => {
    mockRequestReminderPermissionAsync.mockResolvedValue(true);
    mockSyncWaterReminderScheduleAsync.mockResolvedValue(0);
    mockUpdateUserSettings.mockImplementation(async (_uid, update) =>
      createSettings({
        reminders: {
          enabled: update.reminders.enabled ?? false,
          intervalMinutes: update.reminders.intervalMinutes ?? 120,
          quietHours: {
            start: update.reminders.quietHours?.start ?? '22:00',
            end: update.reminders.quietHours?.end ?? '07:00',
          },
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

  it('shows water and weight reminder switches with explicit names', async () => {
    const screen = renderScreen(createSettings({ weekStart: 'sunday' }));
    await settleAsyncState();

    expect(screen.getByText('Water reminder')).toBeTruthy();
    expect(screen.getByText('Weight reminder')).toBeTruthy();
    expect(screen.getByLabelText('Water reminder')).toBeTruthy();
    expect(screen.getByLabelText('Weight reminder')).toBeTruthy();
  });

  it('updates the water reminder helper text with the switch state', async () => {
    const screen = renderScreen(createSettings());
    await settleAsyncState();

    expect(
      screen.getByText('Turn reminders on to get hydration nudges during the day.'),
    ).toBeTruthy();

    await act(async () => {
      fireEvent(screen.getByLabelText('Water reminder'), 'valueChange', true);
    });

    expect(
      screen.getByText(
        'Your next reminders are scheduled locally and will pause during quiet hours.',
      ),
    ).toBeTruthy();
  });

  it('schedules and cancels the weight reminder without rendering status text', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    const screen = renderScreen(createSettings({ weekStart: 'sunday' }));
    await settleAsyncState();

    expect(screen.queryByText('Off')).toBeNull();

    await act(async () => {
      fireEvent(screen.getByLabelText('Weight reminder'), 'valueChange', true);
    });

    expect(scheduleWeeklyWeightReminderAsync).toHaveBeenCalledWith('sunday');
    expect(screen.queryByText('On · Sunday 09:00')).toBeNull();
    expect(screen.getByText('Weekly weigh-in reminder is on.')).toBeTruthy();

    await act(async () => {
      fireEvent(screen.getByLabelText('Weight reminder'), 'valueChange', false);
    });

    expect(mockCancelWeightReminderAsync).toHaveBeenCalled();
    expect(screen.queryByText('Off')).toBeNull();
    expect(screen.getByText('Weekly weigh-in reminder is off.')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows water reminder save feedback inside the screen instead of a native alert', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    mockSyncWaterReminderScheduleAsync.mockResolvedValueOnce(4);
    const screen = renderScreen(createSettings());
    await settleAsyncState();

    await act(async () => {
      fireEvent(screen.getByLabelText('Water reminder'), 'valueChange', true);
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Save'));
    });

    expect(
      screen.getByText('Saved. Scheduled the next 4 water reminders on this device.'),
    ).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('does not sync water reminders when saving enabled water settings fails', async () => {
    mockUpdateUserSettings.mockRejectedValueOnce(new Error('firestore write failed'));
    const screen = renderScreen(createSettings());
    await settleAsyncState();

    await act(async () => {
      fireEvent(screen.getByLabelText('Water reminder'), 'valueChange', true);
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Save'));
    });

    expect(mockUpdateUserSettings).toHaveBeenCalledWith('user-1', {
      reminders: {
        enabled: true,
        intervalMinutes: 120,
        quietHours: {
          start: '22:00',
          end: '07:00',
        },
      },
    });
    expect(mockSyncWaterReminderScheduleAsync).not.toHaveBeenCalled();
  });

  it('does not cancel local water reminders when saving disabled water settings fails', async () => {
    mockUpdateUserSettings.mockRejectedValueOnce(new Error('firestore write failed'));
    const screen = renderScreen(
      createSettings({
        reminders: {
          enabled: true,
          intervalMinutes: 120,
          quietHours: {
            start: '22:00',
            end: '07:00',
          },
        },
      }),
    );
    await settleAsyncState();

    await act(async () => {
      fireEvent(screen.getByLabelText('Water reminder'), 'valueChange', false);
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Save'));
    });

    expect(mockUpdateUserSettings).toHaveBeenCalledWith('user-1', {
      reminders: {
        enabled: false,
        intervalMinutes: 120,
        quietHours: {
          start: '22:00',
          end: '07:00',
        },
      },
    });
    expect(mockSyncWaterReminderScheduleAsync).not.toHaveBeenCalled();
  });

  it('syncs water reminders after saving water settings', async () => {
    const screen = renderScreen(createSettings());
    await settleAsyncState();

    await act(async () => {
      fireEvent(screen.getByLabelText('Water reminder'), 'valueChange', true);
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Save'));
    });

    expect(mockUpdateUserSettings).toHaveBeenCalled();
    expect(mockSyncWaterReminderScheduleAsync).toHaveBeenCalledWith({
      enabled: true,
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
    });
    expect(mockUpdateUserSettings.mock.invocationCallOrder[0]).toBeLessThan(
      mockSyncWaterReminderScheduleAsync.mock.invocationCallOrder[0],
    );
  });
});
