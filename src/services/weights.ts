import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WeightEntryDoc, WeightEntrySource } from '../types/firestore';
import { roundWeightKg } from '../utils/goals';

const WEIGHTS_CACHE_PREFIX = 'gofit:weights:';
const CURRENT_PROFILE_CACHE_PREFIX = 'gofit:profile:';

export interface WeightEntryRecord extends Omit<WeightEntryDoc, 'createdAt'> {
  date: string;
  createdAt: string;
}

export interface AddWeightEntryInput {
  dateKey?: string;
  weightKg: number;
  source?: WeightEntrySource;
}

function getTodayDateKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function getLatestCacheKey(uid: string): string {
  return `${WEIGHTS_CACHE_PREFIX}${uid}:latest`;
}

function getLocalHistoryCacheKey(uid: string): string {
  return `${WEIGHTS_CACHE_PREFIX}${uid}:local-history`;
}

function getRangeCacheKey(uid: string, fromDate: string, toDate: string): string {
  return `${WEIGHTS_CACHE_PREFIX}${uid}:${fromDate}:${toDate}`;
}

function getHistoryCacheKey(uid: string, fromDate: string | null, toDate: string): string {
  return `${WEIGHTS_CACHE_PREFIX}${uid}:${fromDate ?? 'all'}:${toDate}`;
}

function normalizeEntry(date: string, data: Partial<WeightEntryDoc>): WeightEntryRecord {
  return {
    date,
    weightKg: roundWeightKg(data.weightKg ?? 0),
    source: data.source ?? 'manual',
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : date,
  };
}

async function writeLatestWeightCache(uid: string, entry: WeightEntryRecord): Promise<void> {
  await AsyncStorage.setItem(getLatestCacheKey(uid), JSON.stringify(entry));
}

async function readLatestWeightCache(uid: string): Promise<WeightEntryRecord | null> {
  const raw = await AsyncStorage.getItem(getLatestCacheKey(uid));
  return raw ? (JSON.parse(raw) as WeightEntryRecord) : null;
}

async function writeLocalWeightHistory(uid: string, entries: WeightEntryRecord[]): Promise<void> {
  await AsyncStorage.setItem(
    getLocalHistoryCacheKey(uid),
    JSON.stringify(entries.sort((left, right) => left.date.localeCompare(right.date))),
  );
}

async function readLocalWeightHistory(uid: string): Promise<WeightEntryRecord[]> {
  const raw = await AsyncStorage.getItem(getLocalHistoryCacheKey(uid));
  if (!raw) {
    return [];
  }

  return (JSON.parse(raw) as WeightEntryRecord[])
    .map((entry) => normalizeEntry(entry.date, entry))
    .sort((left, right) => left.date.localeCompare(right.date));
}

async function writeWeightHistoryCache(
  uid: string,
  fromDate: string,
  toDate: string,
  entries: WeightEntryRecord[],
): Promise<void> {
  await AsyncStorage.setItem(getRangeCacheKey(uid, fromDate, toDate), JSON.stringify(entries));
}

async function readWeightHistoryCache(
  uid: string,
  fromDate: string,
  toDate: string,
): Promise<WeightEntryRecord[] | null> {
  const raw = await AsyncStorage.getItem(getRangeCacheKey(uid, fromDate, toDate));
  return raw ? (JSON.parse(raw) as WeightEntryRecord[]) : null;
}

async function writeWeightHistorySnapshotCache(
  uid: string,
  fromDate: string | null,
  toDate: string,
  entries: WeightEntryRecord[],
): Promise<void> {
  await AsyncStorage.setItem(getHistoryCacheKey(uid, fromDate, toDate), JSON.stringify(entries));
}

async function readWeightHistorySnapshotCache(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<WeightEntryRecord[] | null> {
  const raw = await AsyncStorage.getItem(getHistoryCacheKey(uid, fromDate, toDate));
  return raw ? (JSON.parse(raw) as WeightEntryRecord[]) : null;
}

async function patchCurrentProfileCache(
  uid: string,
  patch: { weightKg: number; lastWeighInAt: string; updatedAt: string },
): Promise<void> {
  const cacheKey = `${CURRENT_PROFILE_CACHE_PREFIX}${uid}`;
  const raw = await AsyncStorage.getItem(cacheKey);
  if (!raw) {
    return;
  }

  await AsyncStorage.setItem(
    cacheKey,
    JSON.stringify({
      ...(JSON.parse(raw) as object),
      ...patch,
    }),
  );
}

function filterEntriesByRange(
  entries: WeightEntryRecord[],
  fromDate: string | null,
  toDate: string,
): WeightEntryRecord[] {
  return entries.filter((entry) => {
    if (entry.date > toDate) {
      return false;
    }

    return fromDate ? entry.date >= fromDate : true;
  });
}

function getLatestEntry(entries: WeightEntryRecord[]): WeightEntryRecord | null {
  return entries.length > 0 ? entries[entries.length - 1] : null;
}

export async function addWeightEntry(
  uid: string,
  input: AddWeightEntryInput,
): Promise<WeightEntryRecord> {
  const dateKey = input.dateKey ?? getTodayDateKey();
  const weightKg = roundWeightKg(input.weightKg);
  const source = input.source ?? 'manual';
  const createdAt = new Date().toISOString();
  const entry: WeightEntryRecord = {
    date: dateKey,
    weightKg,
    source,
    createdAt,
  };

  const history = await readLocalWeightHistory(uid);
  const nextHistory = [...history.filter((item) => item.date !== dateKey), entry];
  await writeLocalWeightHistory(uid, nextHistory);

  const latest = getLatestEntry(
    nextHistory.sort((left, right) => left.date.localeCompare(right.date)),
  );
  if (latest) {
    await writeLatestWeightCache(uid, latest);
    await patchCurrentProfileCache(uid, {
      weightKg: latest.weightKg,
      lastWeighInAt: latest.date,
      updatedAt: latest.createdAt,
    });
  }

  return entry;
}

export async function refreshLatestWeightCache(uid: string): Promise<WeightEntryRecord | null> {
  const history = await readLocalWeightHistory(uid);
  const latest = getLatestEntry(history);

  if (!latest) {
    await AsyncStorage.removeItem(getLatestCacheKey(uid));
    return null;
  }

  await writeLatestWeightCache(uid, latest);
  return latest;
}

export async function getLatestWeight(uid: string): Promise<WeightEntryRecord | null> {
  const cached = await readLatestWeightCache(uid);

  if (cached) {
    return cached;
  }

  return refreshLatestWeightCache(uid);
}

export async function getWeightHistory(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<WeightEntryRecord[]> {
  const localEntries = filterEntriesByRange(await readLocalWeightHistory(uid), fromDate, toDate);

  if (localEntries.length > 0) {
    if (fromDate) {
      await writeWeightHistoryCache(uid, fromDate, toDate, localEntries);
    }
    await writeWeightHistorySnapshotCache(uid, fromDate, toDate, localEntries);
    return localEntries;
  }

  const cached = await readWeightHistorySnapshotCache(uid, fromDate, toDate);
  if (cached !== null) {
    return cached;
  }

  const rangeCache = fromDate ? await readWeightHistoryCache(uid, fromDate, toDate) : null;
  if (rangeCache) {
    return rangeCache;
  }

  return [];
}

export function subscribeWeightHistory(
  uid: string,
  fromDate: string,
  toDate: string,
  onChange: (entries: WeightEntryRecord[]) => void,
  onError?: (error: Error) => void,
): () => void {
  let isActive = true;

  void getWeightHistory(uid, fromDate, toDate)
    .then((entries) => {
      if (isActive) {
        onChange(entries);
      }
    })
    .catch((error: Error) => {
      if (isActive) {
        onError?.(error);
      }
    });

  return () => {
    isActive = false;
  };
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && getTodayDateKey(date) === value;
}

export function getDefaultWeightDateKey(now = new Date()): string {
  return getTodayDateKey(now);
}
