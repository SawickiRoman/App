import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { ActivityLevel, GoalDirection, Sex } from '../store/onboardingStore';

export interface CurrentProfilePayload {
  sex: Sex;
  age: number;
  weightKg: number;
  heightCm: number;
  goalDirection: GoalDirection;
  paceKgPerWeek: number;
  activityLevel: ActivityLevel;
  goals: {
    calories: number;
    proteinGrams: number;
    fatGrams: number;
    carbsGrams: number;
    waterMl: number;
  };
}

export async function saveOnboardingProfile(
  uid: string,
  payload: CurrentProfilePayload,
): Promise<void> {
  const currentProfileRef = doc(db, 'users', uid, 'profile', 'current');
  const userRef = doc(db, 'users', uid);

  await setDoc(currentProfileRef, {
    ...payload,
    updatedAt: serverTimestamp(),
  });

  await updateDoc(userRef, {
    onboardingComplete: true,
  });
}
