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
import { format } from 'date-fns';
import { db } from './firebase';
import type { UserDayDoc } from '../types/firestore';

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
  }
}

export function subscribeToDayDoc(
  uid: string,
  dateKey: string,
  onChange: (state: DayListenerState) => void,
): Unsubscribe {
  onChange({
    status: 'loading',
    data: getEmptyDayDoc(dateKey),
  });

  return onSnapshot(
    doc(db, 'users', uid, 'days', dateKey),
    (snapshot) => {
      onChange({
        status: 'ready',
        data: snapshot.exists()
          ? ({ ...getEmptyDayDoc(dateKey), ...(snapshot.data() as UserDayDoc) } as UserDayDoc)
          : getEmptyDayDoc(dateKey),
      });
    },
    () => {
      onChange({
        status: 'error',
        data: getEmptyDayDoc(dateKey),
      });
    },
  );
}

export function subscribeToWeekDaySummaries(
  uid: string,
  startDateKey: string,
  endDateKey: string,
  onChange: (days: WeekDaySummary[]) => void,
): Unsubscribe {
  const seed = buildWeekDaySummaries(startDateKey, endDateKey);
  onChange(seed);

  const ref = query(
    collection(db, 'users', uid, 'days'),
    orderBy(documentId()),
    startAt(startDateKey),
    endAt(endDateKey),
  );

  return onSnapshot(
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

      onChange(seed.map((day) => summaries.get(day.date) ?? day));
    },
    () => {
      onChange(seed);
    },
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
