import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteField, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { UserSettingsDoc } from '../types/firestore';

const SETTINGS_CACHE_PREFIX = 'gofit:settings:';

export function buildDefaultSettings(): Omit<UserSettingsDoc, 'updatedAt'> {
  return {
    theme: 'system',
    language: 'en',
    weekStart: 'sunday',
  };
}

type SettingsPayload = Omit<UserSettingsDoc, 'updatedAt'>;

export interface UserSettingsUpdate {
  theme?: UserSettingsDoc['theme'];
  language?: UserSettingsDoc['language'];
  weekStart?: UserSettingsDoc['weekStart'];
}

function normalizeSettings(data?: Partial<UserSettingsDoc> | null): UserSettingsDoc {
  const defaults = buildDefaultSettings();

  return {
    theme: data?.theme ?? defaults.theme,
    language: data?.language ?? defaults.language,
    weekStart: data?.weekStart ?? defaults.weekStart,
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
    updatedAt: new Date().toISOString(),
  };
}

function hasLegacyReminderSettings(data?: Partial<UserSettingsDoc> | null): boolean {
  return typeof data === 'object' && data !== null && 'reminders' in data;
}

async function deleteLegacyReminderSettings(uid: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'settings', 'prefs');
  await setDoc(ref, { reminders: deleteField() }, { merge: true });
}

export async function ensureUserSettings(uid: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'settings', 'prefs');
  const snapshot = await getDoc(ref);
  const data = snapshot.exists() ? (snapshot.data() as Partial<UserSettingsDoc>) : null;

  if (hasLegacyReminderSettings(data)) {
    await deleteLegacyReminderSettings(uid);
  }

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
  const snapshotData = snapshot.exists() ? (snapshot.data() as Partial<UserSettingsDoc>) : null;
  const data = normalizeSettings(snapshotData);

  if (hasLegacyReminderSettings(snapshotData)) {
    await deleteLegacyReminderSettings(uid);
  }

  await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
  return data;
}

export async function refreshSettingsCache(uid: string): Promise<UserSettingsDoc> {
  const ref = doc(db, 'users', uid, 'settings', 'prefs');
  const snapshot = await getDoc(ref);
  const snapshotData = snapshot.exists() ? (snapshot.data() as Partial<UserSettingsDoc>) : null;
  const data = normalizeSettings(snapshotData);

  if (hasLegacyReminderSettings(snapshotData)) {
    await deleteLegacyReminderSettings(uid);
  }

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
  };

  await setDoc(
    ref,
    {
      ...payload,
      reminders: deleteField(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  await writeSettingsCache(uid, nextSettings);
  return nextSettings;
}
