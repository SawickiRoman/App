import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildDefaultLocalReminderSettings,
  getLocalReminderSettings,
  updateLocalWaterReminderSettings,
  updateLocalWeightReminderSettings,
} from '../localReminderSettings';

const asyncStorageMock = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('localReminderSettings', () => {
  it('defaults water and weight reminders to local disabled settings', async () => {
    await expect(getLocalReminderSettings('uid-1')).resolves.toEqual(
      expect.objectContaining({
        water: expect.objectContaining({
          enabled: false,
          intervalMinutes: 120,
          quietHours: {
            start: '22:00',
            end: '07:00',
          },
        }),
        weight: expect.objectContaining({
          enabled: false,
          weekday: 2,
          hour: 9,
          minute: 0,
        }),
      }),
    );
  });

  it('persists water reminder changes without touching Firebase settings', async () => {
    const settings = await updateLocalWaterReminderSettings('uid-1', {
      enabled: true,
      intervalMinutes: 60,
    });

    expect(settings.water).toEqual(
      expect.objectContaining({
        enabled: true,
        intervalMinutes: 60,
      }),
    );
    expect(asyncStorageMock.setItem).toHaveBeenCalledWith(
      'gofit:reminders:uid-1',
      expect.not.stringContaining('"startTime"'),
    );
    await expect(getLocalReminderSettings('uid-1')).resolves.toEqual(settings);
  });

  it('ignores legacy saved water start time values', async () => {
    await AsyncStorage.setItem(
      'gofit:reminders:uid-1',
      JSON.stringify({
        water: {
          enabled: true,
          startTime: '09:30',
          intervalMinutes: 60,
          quietHours: {
            start: '23:00',
            end: '06:30',
          },
          updatedAt: '2026-04-19T12:00:00.000Z',
        },
      }),
    );

    await expect(getLocalReminderSettings('uid-1')).resolves.toEqual(
      expect.objectContaining({
        water: {
          enabled: true,
          intervalMinutes: 60,
          quietHours: {
            start: '23:00',
            end: '06:30',
          },
          updatedAt: '2026-04-19T12:00:00.000Z',
        },
        weight: expect.objectContaining({
          enabled: false,
        }),
      }),
    );
  });

  it('persists weight reminder enablement locally', async () => {
    const settings = await updateLocalWeightReminderSettings('uid-1', {
      enabled: true,
      weekday: 1,
      hour: 9,
      minute: 0,
    });

    expect(settings.weight).toEqual(
      expect.objectContaining({
        enabled: true,
        weekday: 1,
        hour: 9,
        minute: 0,
      }),
    );
    await expect(getLocalReminderSettings('uid-1')).resolves.toEqual(settings);
  });

  it('falls back to defaults and clears corrupt local reminder JSON', async () => {
    await AsyncStorage.setItem('gofit:reminders:uid-1', '{bad json');

    await expect(getLocalReminderSettings('uid-1')).resolves.toEqual(
      buildDefaultLocalReminderSettings(),
    );
    expect(asyncStorageMock.removeItem).toHaveBeenCalledWith('gofit:reminders:uid-1');
  });
});
