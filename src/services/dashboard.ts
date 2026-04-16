import {
  collection,
  doc,
  documentId,
  endAt,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAt,
  type Unsubscribe,
} from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { format } from 'date-fns';
import { db } from './firebase';
import type { UserDayDoc } from '../types/firestore';

const DAY_CACHE_PREFIX = 'gofit:day:';
const WEEK_CACHE_PREFIX = 'gofit:week:';

export interface DayListenerState {
  status: 'loading' | 'ready' | 'error';
  data: UserDayDoc;
}

export interface WeekDaySummary {
  date: string;
  calories: number;
}

export function getEmptyDayDoc(dateKey: string): UserDayDoc {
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

export async function ensureTodayDayDoc(uid: string, dateKey: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'days', dateKey);
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    const nextDoc = getEmptyDayDoc(dateKey);

    await setDoc(ref, {
      ...nextDoc,
      createdAt: serverTimestamp(),
    });
    await writeDayCache(uid, dateKey, nextDoc);
  }
}

export function subscribeToDayDoc(
  uid: string,
  dateKey: string,
  onChange: (state: DayListenerState) => void,
): Unsubscribe {
  let isActive = true;
  onChange({
    status: 'loading',
    data: getEmptyDayDoc(dateKey),
  });

  void readDayCache(uid, dateKey).then((cached) => {
    if (isActive && cached) {
      onChange({
        status: 'ready',
        data: cached,
      });
    }
  });

  const unsubscribe = onSnapshot(
    doc(db, 'users', uid, 'days', dateKey),
    (snapshot) => {
      const nextDay = snapshot.exists()
        ? ({ ...getEmptyDayDoc(dateKey), ...(snapshot.data() as UserDayDoc) } as UserDayDoc)
        : getEmptyDayDoc(dateKey);
      void writeDayCache(uid, dateKey, nextDay);
      onChange({
        status: 'ready',
        data: nextDay,
      });
    },
    () => {
      void readDayCache(uid, dateKey).then((cached) => {
        if (!isActive) {
          return;
        }

        onChange({
          status: cached ? 'ready' : 'error',
          data: cached ?? getEmptyDayDoc(dateKey),
        });
      });
    },
  );

  return () => {
    isActive = false;
    unsubscribe();
  };
}

export function subscribeToWeekDaySummaries(
  uid: string,
  startDateKey: string,
  endDateKey: string,
  onChange: (days: WeekDaySummary[]) => void,
): Unsubscribe {
  let isActive = true;
  const seed = buildWeekDaySummaries(startDateKey, endDateKey);
  onChange(seed);

  void readWeekCache(uid, startDateKey, endDateKey).then((cached) => {
    if (isActive && cached.length > 0) {
      onChange(cached);
    }
  });

  const ref = query(
    collection(db, 'users', uid, 'days'),
    orderBy(documentId()),
    startAt(startDateKey),
    endAt(endDateKey),
  );

  const unsubscribe = onSnapshot(
    ref,
    (snapshot) => {
      const summaries = new Map(seed.map((day) => [day.date, day]));

      snapshot.forEach((documentSnapshot) => {
        const data = documentSnapshot.data() as UserDayDoc;
        summaries.set(documentSnapshot.id, {
          date: documentSnapshot.id,
          calories: data.totals?.calories ?? 0,
        });
      });

      const nextSummaries = seed.map((day) => summaries.get(day.date) ?? day);
      void writeWeekCache(uid, startDateKey, endDateKey, nextSummaries);
      onChange(nextSummaries);
    },
    () => {
      void readWeekCache(uid, startDateKey, endDateKey).then((cached) => {
        if (!isActive) {
          return;
        }

        onChange(cached.length > 0 ? cached : seed);
      });
    },
  );

  return () => {
    isActive = false;
    unsubscribe();
  };
}

async function readDayCache(uid: string, dateKey: string): Promise<UserDayDoc | null> {
  const raw = await AsyncStorage.getItem(`${DAY_CACHE_PREFIX}${uid}:${dateKey}`);
  if (!raw) {
    return null;
  }

  return {
    ...getEmptyDayDoc(dateKey),
    ...(JSON.parse(raw) as UserDayDoc),
  };
}

async function writeDayCache(uid: string, dateKey: string, data: UserDayDoc): Promise<void> {
  await AsyncStorage.setItem(`${DAY_CACHE_PREFIX}${uid}:${dateKey}`, JSON.stringify(data));
}

async function readWeekCache(
  uid: string,
  startDateKey: string,
  endDateKey: string,
): Promise<WeekDaySummary[]> {
  const raw = await AsyncStorage.getItem(`${WEEK_CACHE_PREFIX}${uid}:${startDateKey}:${endDateKey}`);
  if (!raw) {
    return [];
  }

  return JSON.parse(raw) as WeekDaySummary[];
}

async function writeWeekCache(
  uid: string,
  startDateKey: string,
  endDateKey: string,
  data: WeekDaySummary[],
): Promise<void> {
  await AsyncStorage.setItem(
    `${WEEK_CACHE_PREFIX}${uid}:${startDateKey}:${endDateKey}`,
    JSON.stringify(data),
  );
}

function buildWeekDaySummaries(startDateKey: string, endDateKey: string): WeekDaySummary[] {
  const dates: WeekDaySummary[] = [];
  const cursor = new Date(`${startDateKey}T00:00:00`);
  const end = new Date(`${endDateKey}T00:00:00`);

  while (cursor <= end) {
    dates.push({
      date: format(cursor, 'yyyy-MM-dd'),
      calories: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}
