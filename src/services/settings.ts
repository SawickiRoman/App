import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { UserSettingsDoc } from '../types/firestore';

const SETTINGS_CACHE_PREFIX = 'gofit:settings:';

export function buildDefaultSettings(): Omit<UserSettingsDoc, 'updatedAt'> {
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
  };
}

type SettingsPayload = Omit<UserSettingsDoc, 'updatedAt'>;

export interface UserSettingsUpdate {
  theme?: UserSettingsDoc['theme'];
  language?: UserSettingsDoc['language'];
  weekStart?: UserSettingsDoc['weekStart'];
  reminders?: Partial<UserSettingsDoc['reminders']> & {
    quietHours?: Partial<UserSettingsDoc['reminders']['quietHours']>;
  };
}

function normalizeSettings(data?: Partial<UserSettingsDoc> | null): UserSettingsDoc {
  const defaults = buildDefaultSettings();

  return {
    theme: data?.theme ?? defaults.theme,
    language: data?.language ?? defaults.language,
    weekStart: data?.weekStart ?? defaults.weekStart,
    reminders: {
      enabled: data?.reminders?.enabled ?? defaults.reminders.enabled,
      intervalMinutes: data?.reminders?.intervalMinutes ?? defaults.reminders.intervalMinutes,
      quietHours: {
        start: data?.reminders?.quietHours?.start ?? defaults.reminders.quietHours.start,
        end: data?.reminders?.quietHours?.end ?? defaults.reminders.quietHours.end,
      },
    },
    updatedAt: data?.updatedAt ?? new Date().toISOString(),
  };
}

async function writeSettingsCache(uid: string, data: UserSettingsDoc): Promise<void> {
  await AsyncStorage.setItem(`${SETTINGS_CACHE_PREFIX}${uid}`, JSON.stringify(data));
}

function mergeSettings(current: UserSettingsDoc, update: UserSettingsUpdate): UserSettingsDoc {
  return {
    ...current,
    ...update,
    reminders: update.reminders
      ? {
          ...current.reminders,
          ...update.reminders,
          quietHours: update.reminders.quietHours
            ? {
                ...current.reminders.quietHours,
                ...update.reminders.quietHours,
              }
            : current.reminders.quietHours,
        }
      : current.reminders,
    updatedAt: new Date().toISOString(),
  };
}

export async function ensureUserSettings(uid: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'settings', 'prefs');
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    await setDoc(ref, {
      ...buildDefaultSettings(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function getSettingsWithCache(uid: string): Promise<UserSettingsDoc> {
  const cacheKey = `${SETTINGS_CACHE_PREFIX}${uid}`;
  const ref = doc(db, 'users', uid, 'settings', 'prefs');

  const cached = await AsyncStorage.getItem(cacheKey);
  if (cached) {
    void refreshSettingsCache(uid).catch(() => undefined);
    return normalizeSettings(JSON.parse(cached) as UserSettingsDoc);
  }

  const snapshot = await getDoc(ref);
  const data = normalizeSettings(snapshot.exists() ? (snapshot.data() as UserSettingsDoc) : null);

  await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
  return data;
}

export async function refreshSettingsCache(uid: string): Promise<UserSettingsDoc> {
  const ref = doc(db, 'users', uid, 'settings', 'prefs');
  const snapshot = await getDoc(ref);
  const data = normalizeSettings(snapshot.exists() ? (snapshot.data() as UserSettingsDoc) : null);

  await writeSettingsCache(uid, data);
  return data;
}

export async function updateUserSettings(
  uid: string,
  update: UserSettingsUpdate,
): Promise<UserSettingsDoc> {
  const ref = doc(db, 'users', uid, 'settings', 'prefs');
  const current = await getSettingsWithCache(uid);
  const nextSettings = mergeSettings(current, update);
  const payload: SettingsPayload = {
    theme: nextSettings.theme,
    language: nextSettings.language,
    weekStart: nextSettings.weekStart,
    reminders: nextSettings.reminders,
  };

  await setDoc(
    ref,
    {
      ...payload,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  await writeSettingsCache(uid, nextSettings);
  return nextSettings;
}
