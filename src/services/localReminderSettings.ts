import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QuietHours } from '../utils/reminders';

const LOCAL_REMINDER_SETTINGS_PREFIX = 'gofit:reminders:';
const DEFAULT_UPDATED_AT = '1970-01-01T00:00:00.000Z';

export interface LocalWaterReminderSettings {
  enabled: boolean;
  startTime: string;
  intervalMinutes: number;
  quietHours: QuietHours;
  updatedAt: string;
}

export interface LocalWeightReminderSettings {
  enabled: boolean;
  weekday: number;
  hour: number;
  minute: number;
  updatedAt: string;
}

export interface LocalReminderSettings {
  water: LocalWaterReminderSettings;
  weight: LocalWeightReminderSettings;
}

export type LocalWaterReminderUpdate = Partial<
  Omit<LocalWaterReminderSettings, 'quietHours' | 'updatedAt'>
> & {
  quietHours?: Partial<QuietHours>;
};

export type LocalWeightReminderUpdate = Partial<Omit<LocalWeightReminderSettings, 'updatedAt'>>;

export function buildDefaultLocalReminderSettings(): LocalReminderSettings {
  return {
    water: {
      enabled: false,
      startTime: '08:00',
      intervalMinutes: 120,
      quietHours: {
        start: '22:00',
        end: '07:00',
      },
      updatedAt: DEFAULT_UPDATED_AT,
    },
    weight: {
      enabled: false,
      weekday: 2,
      hour: 9,
      minute: 0,
      updatedAt: DEFAULT_UPDATED_AT,
    },
  };
}

function getLocalReminderSettingsKey(uid: string): string {
  return `${LOCAL_REMINDER_SETTINGS_PREFIX}${uid}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeLocalReminderSettings(data: unknown): LocalReminderSettings {
  const defaults = buildDefaultLocalReminderSettings();
  const root = isObject(data) ? data : {};
  const water = isObject(root.water) ? root.water : {};
  const quietHours = isObject(water.quietHours) ? water.quietHours : {};
  const weight = isObject(root.weight) ? root.weight : {};

  return {
    water: {
      enabled: typeof water.enabled === 'boolean' ? water.enabled : defaults.water.enabled,
      startTime: typeof water.startTime === 'string' ? water.startTime : defaults.water.startTime,
      intervalMinutes:
        typeof water.intervalMinutes === 'number'
          ? water.intervalMinutes
          : defaults.water.intervalMinutes,
      quietHours: {
        start:
          typeof quietHours.start === 'string' ? quietHours.start : defaults.water.quietHours.start,
        end: typeof quietHours.end === 'string' ? quietHours.end : defaults.water.quietHours.end,
      },
      updatedAt: typeof water.updatedAt === 'string' ? water.updatedAt : defaults.water.updatedAt,
    },
    weight: {
      enabled: typeof weight.enabled === 'boolean' ? weight.enabled : defaults.weight.enabled,
      weekday: typeof weight.weekday === 'number' ? weight.weekday : defaults.weight.weekday,
      hour: typeof weight.hour === 'number' ? weight.hour : defaults.weight.hour,
      minute: typeof weight.minute === 'number' ? weight.minute : defaults.weight.minute,
      updatedAt:
        typeof weight.updatedAt === 'string' ? weight.updatedAt : defaults.weight.updatedAt,
    },
  };
}

async function writeLocalReminderSettings(
  uid: string,
  settings: LocalReminderSettings,
): Promise<void> {
  await AsyncStorage.setItem(getLocalReminderSettingsKey(uid), JSON.stringify(settings));
}

export async function getLocalReminderSettings(uid: string): Promise<LocalReminderSettings> {
  const key = getLocalReminderSettingsKey(uid);
  const raw = await AsyncStorage.getItem(key);

  if (!raw) {
    return buildDefaultLocalReminderSettings();
  }

  try {
    return normalizeLocalReminderSettings(JSON.parse(raw) as unknown);
  } catch {
    await AsyncStorage.removeItem(key);
    return buildDefaultLocalReminderSettings();
  }
}

export async function updateLocalWaterReminderSettings(
  uid: string,
  update: LocalWaterReminderUpdate,
): Promise<LocalReminderSettings> {
  const current = await getLocalReminderSettings(uid);
  const next: LocalReminderSettings = {
    ...current,
    water: {
      ...current.water,
      ...update,
      quietHours: update.quietHours
        ? {
            ...current.water.quietHours,
            ...update.quietHours,
          }
        : current.water.quietHours,
      updatedAt: new Date().toISOString(),
    },
  };

  await writeLocalReminderSettings(uid, next);
  return next;
}

export async function updateLocalWeightReminderSettings(
  uid: string,
  update: LocalWeightReminderUpdate,
): Promise<LocalReminderSettings> {
  const current = await getLocalReminderSettings(uid);
  const next: LocalReminderSettings = {
    ...current,
    weight: {
      ...current.weight,
      ...update,
      updatedAt: new Date().toISOString(),
    },
  };

  await writeLocalReminderSettings(uid, next);
  return next;
}
