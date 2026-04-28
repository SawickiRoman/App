import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection,
  doc,
  documentId,
  endAt,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAt,
  type DocumentData,
  type QueryConstraint,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type { WeightEntryDoc, WeightEntrySource } from '../types/firestore';
import { roundWeightKg } from '../utils/goals';

const WEIGHTS_CACHE_PREFIX = 'gofit:weights:';
const CURRENT_PROFILE_CACHE_PREFIX = 'gofit:profile:';

export interface WeightEntryRecord extends WeightEntryDoc {
  date: string;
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
    createdAt: data.createdAt ?? date,
  };
}

async function writeLatestWeightCache(uid: string, entry: WeightEntryRecord): Promise<void> {
  await AsyncStorage.setItem(getLatestCacheKey(uid), JSON.stringify(entry));
}

async function readLatestWeightCache(uid: string): Promise<WeightEntryRecord | null> {
  const raw = await AsyncStorage.getItem(getLatestCacheKey(uid));
  return raw ? (JSON.parse(raw) as WeightEntryRecord) : null;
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

function entriesFromSnapshot(snapshot: QuerySnapshot<DocumentData>): WeightEntryRecord[] {
  const entries: WeightEntryRecord[] = [];

  snapshot.forEach((documentSnapshot) => {
    entries.push(normalizeEntry(documentSnapshot.id, documentSnapshot.data() as WeightEntryDoc));
  });

  return entries.sort((left, right) => left.date.localeCompare(right.date));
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

  await setDoc(
    doc(db, 'users', uid, 'weights', dateKey),
    {
      weightKg,
      source,
      createdAt: serverTimestamp(),
    } satisfies WeightEntryDoc,
    { merge: true },
  );

  await setDoc(
    doc(db, 'users', uid, 'profile', 'current'),
    {
      weightKg,
      lastWeighInAt: dateKey,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  await writeLatestWeightCache(uid, entry);
  await patchCurrentProfileCache(uid, {
    weightKg,
    lastWeighInAt: dateKey,
    updatedAt: createdAt,
  });

  return entry;
}

export async function refreshLatestWeightCache(uid: string): Promise<WeightEntryRecord | null> {
  const snapshot = await getDocs(
    query(collection(db, 'users', uid, 'weights'), orderBy(documentId(), 'desc'), limit(1)),
  );
  const latestDocument = snapshot.docs[0];

  if (!latestDocument) {
    await AsyncStorage.removeItem(getLatestCacheKey(uid));
    return null;
  }

  const latest = normalizeEntry(latestDocument.id, latestDocument.data() as WeightEntryDoc);
  await writeLatestWeightCache(uid, latest);
  return latest;
}

export async function getLatestWeight(uid: string): Promise<WeightEntryRecord | null> {
  const cached = await readLatestWeightCache(uid);

  if (cached) {
    void refreshLatestWeightCache(uid).catch(() => undefined);
    return cached;
  }

  return refreshLatestWeightCache(uid);
}

async function refreshWeightHistoryCache(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<WeightEntryRecord[]> {
  const constraints: QueryConstraint[] = [orderBy(documentId())];

  if (fromDate) {
    constraints.push(startAt(fromDate), endAt(toDate));
  }

  const snapshot = await getDocs(query(collection(db, 'users', uid, 'weights'), ...constraints));
  const entries = entriesFromSnapshot(snapshot);
  await writeWeightHistorySnapshotCache(uid, fromDate, toDate, entries);
  return entries;
}

export async function getWeightHistory(
  uid: string,
  fromDate: string | null,
  toDate: string,
): Promise<WeightEntryRecord[]> {
  const cached = await readWeightHistorySnapshotCache(uid, fromDate, toDate);

  if (cached !== null && cached.length > 0) {
    void refreshWeightHistoryCache(uid, fromDate, toDate).catch(() => undefined);
    return cached;
  }

  try {
    return await refreshWeightHistoryCache(uid, fromDate, toDate);
  } catch (error) {
    if (cached !== null) return cached;
    const rangeCache = fromDate ? await readWeightHistoryCache(uid, fromDate, toDate) : null;
    if (rangeCache) {
      return rangeCache;
    }
    throw error;
  }
}

export function subscribeWeightHistory(
  uid: string,
  fromDate: string,
  toDate: string,
  onChange: (entries: WeightEntryRecord[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  let isActive = true;

  void readWeightHistoryCache(uid, fromDate, toDate).then((cached) => {
    if (isActive && cached) {
      onChange(cached);
    }
  });

  const ref = query(
    collection(db, 'users', uid, 'weights'),
    orderBy(documentId()),
    startAt(fromDate),
    endAt(toDate),
  );

  const unsubscribe = onSnapshot(
    ref,
    (snapshot) => {
      const entries = entriesFromSnapshot(snapshot);
      void writeWeightHistoryCache(uid, fromDate, toDate, entries);
      void writeWeightHistorySnapshotCache(uid, fromDate, toDate, entries);
      onChange(entries);
    },
    (error) => {
      void readWeightHistoryCache(uid, fromDate, toDate).then((cached) => {
        if (isActive && cached) {
          onChange(cached);
        }
      });
      onError?.(error);
    },
  );

  return () => {
    isActive = false;
    unsubscribe();
  };
}
