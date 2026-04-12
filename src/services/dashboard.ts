import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { UserDayDoc } from '../types/firestore';

export async function ensureTodayDayDoc(uid: string, dateKey: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'days', dateKey);
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    const nextDoc: UserDayDoc = {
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

    await setDoc(ref, {
      ...nextDoc,
      createdAt: serverTimestamp(),
    });
  }
}
