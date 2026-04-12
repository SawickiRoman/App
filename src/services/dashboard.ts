import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type { UserDayDoc } from '../types/firestore';

export interface DayListenerState {
  status: 'loading' | 'ready' | 'error';
  data: UserDayDoc;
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
