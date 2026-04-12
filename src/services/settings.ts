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
    void refreshSettingsCache(uid);
    return JSON.parse(cached) as UserSettingsDoc;
  }

  const snapshot = await getDoc(ref);
  const data = snapshot.exists()
    ? (snapshot.data() as UserSettingsDoc)
    : ({ ...buildDefaultSettings(), updatedAt: new Date().toISOString() } as UserSettingsDoc);

  await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
  return data;
}

export async function refreshSettingsCache(uid: string): Promise<UserSettingsDoc> {
  const cacheKey = `${SETTINGS_CACHE_PREFIX}${uid}`;
  const ref = doc(db, 'users', uid, 'settings', 'prefs');
  const snapshot = await getDoc(ref);
  const data = snapshot.exists()
    ? (snapshot.data() as UserSettingsDoc)
    : ({ ...buildDefaultSettings(), updatedAt: new Date().toISOString() } as UserSettingsDoc);

  await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
  return data;
}
