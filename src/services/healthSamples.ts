import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, onSnapshot, serverTimestamp, setDoc, type Unsubscribe } from 'firebase/firestore';
import { db } from './firebase';
import type { HealthSampleDoc } from '../types/firestore';

const HEALTH_SAMPLE_CACHE_PREFIX = 'gofit:healthSamples:';

function getHealthSampleCacheKey(uid: string, dateKey: string): string {
  return `${HEALTH_SAMPLE_CACHE_PREFIX}${uid}:${dateKey}`;
}

function normalizeNonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function normalizeWeightKg(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }

  return Math.round(value * 10) / 10;
}

export function normalizeHealthSample(
  dateKey: string,
  data: Partial<HealthSampleDoc>,
): HealthSampleDoc {
  return {
    date: typeof data.date === 'string' ? data.date : dateKey,
    steps: normalizeNonNegativeInteger(data.steps),
    activeKcal: normalizeNonNegativeInteger(data.activeKcal),
    sleepMinutes: normalizeNonNegativeInteger(data.sleepMinutes),
    weightKg: normalizeWeightKg(data.weightKg),
    source: 'health_connect',
    selectedSourceIds: normalizeStringArray(data.selectedSourceIds),
    metricSourceSummary: normalizeMetricSourceSummary(data.metricSourceSummary),
    syncedAt: typeof data.syncedAt === 'string' ? data.syncedAt : dateKey,
  };
}

function normalizeStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const normalized = value.filter((entry): entry is string => typeof entry === 'string');
  return normalized.length > 0 ? [...new Set(normalized)] : undefined;
}

function normalizeMetricSourceSummary(
  value: Partial<HealthSampleDoc>['metricSourceSummary'],
): HealthSampleDoc['metricSourceSummary'] | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const summary: HealthSampleDoc['metricSourceSummary'] = {};
  for (const metric of ['steps', 'activeKcal', 'sleepMinutes', 'weightKg'] as const) {
    const entry = value[metric];
    if (!entry || typeof entry !== 'object') {
      continue;
    }

    summary[metric] = {
      selectedSourceIds: normalizeStringArray(entry.selectedSourceIds) ?? [],
      usedFallback: Boolean(entry.usedFallback),
    };
  }

  return Object.keys(summary).length > 0 ? summary : undefined;
}

export async function saveHealthSample(
  uid: string,
  sample: HealthSampleDoc,
): Promise<HealthSampleDoc> {
  const normalized = normalizeHealthSample(sample.date, sample);
  const ref = doc(db, 'users', uid, 'healthSamples', normalized.date);

  await setDoc(
    ref,
    {
      ...normalized,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
  await AsyncStorage.setItem(
    getHealthSampleCacheKey(uid, normalized.date),
    JSON.stringify(normalized),
  );

  return normalized;
}

export async function getCachedHealthSample(
  uid: string,
  dateKey: string,
): Promise<HealthSampleDoc | null> {
  const raw = await AsyncStorage.getItem(getHealthSampleCacheKey(uid, dateKey));
  return raw ? normalizeHealthSample(dateKey, JSON.parse(raw) as Partial<HealthSampleDoc>) : null;
}

export function subscribeToHealthSample(
  uid: string,
  dateKey: string,
  onChange: (sample: HealthSampleDoc | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  let isActive = true;

  void getCachedHealthSample(uid, dateKey)
    .then((cached) => {
      if (isActive && cached) {
        onChange(cached);
      }
    })
    .catch((error: Error) => {
      if (isActive) {
        onError?.(error);
      }
    });

  const unsubscribe = onSnapshot(
    doc(db, 'users', uid, 'healthSamples', dateKey),
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(null);
        return;
      }

      const sample = normalizeHealthSample(dateKey, snapshot.data() as Partial<HealthSampleDoc>);
      void AsyncStorage.setItem(getHealthSampleCacheKey(uid, dateKey), JSON.stringify(sample));
      onChange(sample);
    },
    (error) => {
      void getCachedHealthSample(uid, dateKey)
        .then((cached) => {
          if (isActive) {
            onChange(cached);
          }
        })
        .catch(() => {
          if (isActive) {
            onError?.(error instanceof Error ? error : new Error(String(error)));
          }
        });
    },
  );

  return () => {
    isActive = false;
    unsubscribe();
  };
}
