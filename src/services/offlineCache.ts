import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UserDayDoc } from '../types/firestore';

export const DAY_CACHE_PREFIX = 'gofit:day:';
const DAY_CACHE_VERSION = 1;
const DEFAULT_TTL_DAYS = 7;

interface DayCacheEnvelope {
  version: typeof DAY_CACHE_VERSION;
  cachedAt: string;
  data: UserDayDoc;
}

function getEmptyCachedDay(dateKey: string): UserDayDoc {
  return {
    date: dateKey,
    totals: {
      calories: 0,
      proteinGrams: 0,
      fatGrams: 0,
      carbsGrams: 0,
    },
    meals: [],
    water_ml: 0,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function normalizeCachedDay(dateKey: string, data: Partial<UserDayDoc> = {}): UserDayDoc {
  return {
    ...getEmptyCachedDay(dateKey),
    ...data,
    date: dateKey,
    totals: {
      ...getEmptyCachedDay(dateKey).totals,
      ...(isObject(data.totals) ? data.totals : {}),
    },
    meals: Array.isArray(data.meals) ? data.meals : [],
    water_ml: typeof data.water_ml === 'number' ? data.water_ml : 0,
  };
}

export function getDayCacheKey(uid: string, dateKey: string): string {
  return `${DAY_CACHE_PREFIX}${uid}:${dateKey}`;
}

export async function getCachedDay(uid: string, dateKey: string): Promise<UserDayDoc | null> {
  const raw = await AsyncStorage.getItem(getDayCacheKey(uid, dateKey));
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    const maybeData =
      isObject(parsed) && 'data' in parsed
        ? (parsed.data as Partial<UserDayDoc>)
        : (parsed as Partial<UserDayDoc>);

    return normalizeCachedDay(dateKey, maybeData);
  } catch {
    await invalidateCachedDay(uid, dateKey);
    return null;
  }
}

export async function setCachedDay(uid: string, dateKey: string, data: UserDayDoc): Promise<void> {
  const envelope: DayCacheEnvelope = {
    version: DAY_CACHE_VERSION,
    cachedAt: new Date().toISOString(),
    data: normalizeCachedDay(dateKey, data),
  };

  await AsyncStorage.setItem(getDayCacheKey(uid, dateKey), JSON.stringify(envelope));
}

export async function updateCachedDay(
  uid: string,
  dateKey: string,
  updater: (current: UserDayDoc) => UserDayDoc,
): Promise<UserDayDoc> {
  const current = (await getCachedDay(uid, dateKey)) ?? getEmptyCachedDay(dateKey);
  const nextDay = normalizeCachedDay(dateKey, updater(current));
  await setCachedDay(uid, dateKey, nextDay);
  return nextDay;
}

export async function invalidateCachedDay(uid: string, dateKey: string): Promise<void> {
  await AsyncStorage.removeItem(getDayCacheKey(uid, dateKey));
}

export async function sweepExpiredDayCaches(
  now = new Date(),
  ttlDays = DEFAULT_TTL_DAYS,
): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const cutoffDate = new Date(now);
  cutoffDate.setHours(0, 0, 0, 0);
  cutoffDate.setDate(cutoffDate.getDate() - ttlDays);
  const cutoffDateKey = toDateKey(cutoffDate);

  const expiredKeys = keys.filter((key) => {
    if (!key.startsWith(DAY_CACHE_PREFIX)) {
      return false;
    }

    const dateKey = key.slice(key.lastIndexOf(':') + 1);
    return /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey < cutoffDateKey;
  });

  await Promise.all(expiredKeys.map((key) => AsyncStorage.removeItem(key)));
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
