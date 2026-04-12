import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { calculateWaterGoal } from '../calc/water';
import { db } from './firebase';
import type { ActivityLevel, GoalDirection, Sex } from '../store/onboardingStore';
import type { UserProfileCurrentDoc } from '../types/firestore';
import { ensureUserSettings } from './settings';

const PROFILE_CACHE_PREFIX = 'gofit:profile:';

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
  const profileDoc: UserProfileCurrentDoc = {
    ...payload,
    updatedAt: new Date().toISOString(),
  };

  await setDoc(currentProfileRef, {
    ...profileDoc,
    updatedAt: serverTimestamp(),
  });

  await updateDoc(userRef, {
    onboardingComplete: true,
  });

  await ensureUserSettings(uid);
  await AsyncStorage.setItem(`${PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(profileDoc));
}

export async function getCurrentProfileWithCache(
  uid: string,
): Promise<UserProfileCurrentDoc | null> {
  const cacheKey = `${PROFILE_CACHE_PREFIX}${uid}`;
  const cached = await AsyncStorage.getItem(cacheKey);

  if (cached) {
    void refreshCurrentProfileCache(uid);
    return JSON.parse(cached) as UserProfileCurrentDoc;
  }

  return refreshCurrentProfileCache(uid);
}

export async function refreshCurrentProfileCache(
  uid: string,
): Promise<UserProfileCurrentDoc | null> {
  const ref = doc(db, 'users', uid, 'profile', 'current');
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data() as UserProfileCurrentDoc;
  await AsyncStorage.setItem(`${PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(data));
  return data;
}

export async function updateWeatherAdjustment(
  uid: string,
  profile: UserProfileCurrentDoc,
  snapshot: { tempC: number; isHot: boolean },
): Promise<UserProfileCurrentDoc> {
  const adjustedWaterMl = calculateWaterGoal({
    weightKg: profile.weightKg,
    activityLevel: profile.activityLevel,
    isHotClimate: snapshot.isHot,
  });

  const nextProfile: UserProfileCurrentDoc = {
    ...profile,
    goals: {
      ...profile.goals,
      waterMl: adjustedWaterMl,
    },
    weather: {
      tempC: snapshot.tempC,
      isHot: snapshot.isHot,
      adjustedWaterMl,
      updatedAt: new Date().toISOString(),
    },
    updatedAt: new Date().toISOString(),
  };

  await setDoc(
    doc(db, 'users', uid, 'profile', 'current'),
    {
      ...nextProfile,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  await AsyncStorage.setItem(`${PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(nextProfile));
  return nextProfile;
}
