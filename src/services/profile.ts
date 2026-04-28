import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { calculateDailyGoals } from '../calc/engine';
import { calculateWaterGoal } from '../calc/water';
import { patchUserProfileCache } from './auth';
import { db } from './firebase';
import type { ActivityLevel, GoalDirection, Sex } from '../store/onboardingStore';
import type {
  UserGoalOverrides,
  UserGoalTargets,
  UserProfileCurrentDoc,
  WeightEntrySource,
} from '../types/firestore';
import {
  applyGoalOverrides,
  buildDefaultDesiredWeightKg,
  normalizeGoalOverrides,
  roundWeightKg,
} from '../utils/goals';
import { ensureUserSettings } from './settings';

const PROFILE_CACHE_PREFIX = 'gofit:profile:';
const WEIGHTS_CACHE_PREFIX = 'gofit:weights:';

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

export interface UpdateCurrentProfileGoalsInput {
  weightKg: number;
  desiredWeightKg: number;
  goalDirection: GoalDirection;
  paceKgPerWeek: number;
  goalOverrides?: Partial<UserGoalOverrides>;
}

function normalizeGoalTargets(targets: UserGoalTargets): UserGoalTargets {
  return {
    calories: Math.round(targets.calories),
    proteinGrams: Math.round(targets.proteinGrams),
    fatGrams: Math.round(targets.fatGrams),
    carbsGrams: Math.round(targets.carbsGrams),
    waterMl: Math.round(targets.waterMl),
  };
}

function getTodayDateKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

async function writeLatestWeightCache(
  uid: string,
  entry: { date: string; weightKg: number; source: 'manual'; createdAt: string },
): Promise<void> {
  await AsyncStorage.setItem(`${WEIGHTS_CACHE_PREFIX}${uid}:latest`, JSON.stringify(entry));
}

function getUpdatedAtString(updatedAt: UserProfileCurrentDoc['updatedAt']): string | undefined {
  return typeof updatedAt === 'string' ? updatedAt : undefined;
}

function buildActiveGoals(
  computedGoals: UserGoalTargets,
  goalOverrides?: Partial<UserGoalOverrides> | null,
): UserGoalTargets {
  return applyGoalOverrides(normalizeGoalTargets(computedGoals), goalOverrides);
}

function normalizeCurrentProfile(profile: UserProfileCurrentDoc): UserProfileCurrentDoc {
  const computedGoals = normalizeGoalTargets(profile.computedGoals ?? profile.goals);
  const goalOverrides = normalizeGoalOverrides(profile.goalOverrides);
  const updatedAt = getUpdatedAtString(profile.updatedAt);

  return {
    ...profile,
    weightKg: roundWeightKg(profile.weightKg),
    startingWeightKg: roundWeightKg(profile.startingWeightKg ?? profile.weightKg),
    desiredWeightKg: roundWeightKg(
      profile.desiredWeightKg ??
        buildDefaultDesiredWeightKg(profile.weightKg, profile.goalDirection),
    ),
    paceKgPerWeek: profile.goalDirection === 'maintain' ? 0 : profile.paceKgPerWeek,
    lastWeighInAt: profile.lastWeighInAt ?? updatedAt ?? new Date().toISOString(),
    computedGoals,
    goalOverrides,
    goals: buildActiveGoals(computedGoals, goalOverrides),
  };
}

export async function saveOnboardingProfile(
  uid: string,
  payload: CurrentProfilePayload,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const currentProfileRef = doc(db, 'users', uid, 'profile', 'current');
  const userRef = doc(db, 'users', uid);
  const profileDoc: UserProfileCurrentDoc = {
    ...payload,
    weightKg: roundWeightKg(payload.weightKg),
    startingWeightKg: roundWeightKg(payload.weightKg),
    desiredWeightKg: buildDefaultDesiredWeightKg(payload.weightKg, payload.goalDirection),
    lastWeighInAt: nowIso,
    computedGoals: normalizeGoalTargets(payload.goals),
    goalOverrides: normalizeGoalOverrides(),
    updatedAt: nowIso,
  };

  await setDoc(currentProfileRef, {
    ...profileDoc,
    updatedAt: serverTimestamp(),
  });

  await updateDoc(userRef, {
    onboardingComplete: true,
  });
  await patchUserProfileCache(uid, { onboardingComplete: true });

  const dateKey = getTodayDateKey();
  await setDoc(
    doc(db, 'users', uid, 'weights', dateKey),
    {
      weightKg: roundWeightKg(payload.weightKg),
      source: 'manual' as WeightEntrySource,
      createdAt: serverTimestamp(),
    },
    { merge: true },
  );
  await writeLatestWeightCache(uid, {
    date: dateKey,
    weightKg: roundWeightKg(payload.weightKg),
    source: 'manual',
    createdAt: nowIso,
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
    void refreshCurrentProfileCache(uid).catch(() => undefined);
    return normalizeCurrentProfile(JSON.parse(cached) as UserProfileCurrentDoc);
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

  const data = normalizeCurrentProfile(snapshot.data() as UserProfileCurrentDoc);
  await AsyncStorage.setItem(`${PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(data));
  return data;
}

export async function updateWeatherAdjustment(
  uid: string,
  profile: UserProfileCurrentDoc,
  snapshot: { tempC: number; isHot: boolean; locationName: string },
): Promise<UserProfileCurrentDoc> {
  const normalizedProfile = normalizeCurrentProfile(profile);
  const adjustedWaterMl = calculateWaterGoal({
    weightKg: normalizedProfile.weightKg,
    activityLevel: normalizedProfile.activityLevel,
    isHotClimate: snapshot.isHot,
  });
  const computedGoals = normalizeGoalTargets({
    ...(normalizedProfile.computedGoals ?? normalizedProfile.goals),
    waterMl: adjustedWaterMl,
  });

  const nextProfile: UserProfileCurrentDoc = {
    ...normalizedProfile,
    computedGoals,
    goals: buildActiveGoals(computedGoals, normalizedProfile.goalOverrides),
    weather: {
      tempC: snapshot.tempC,
      isHot: snapshot.isHot,
      locationName: snapshot.locationName,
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

export async function updateCurrentProfileGoals(
  uid: string,
  profile: UserProfileCurrentDoc,
  input: UpdateCurrentProfileGoalsInput,
): Promise<UserProfileCurrentDoc> {
  const normalizedProfile = normalizeCurrentProfile(profile);
  const nextWeightKg = roundWeightKg(input.weightKg);
  const nextDesiredWeightKg = roundWeightKg(input.desiredWeightKg);
  const nextGoalDirection = input.goalDirection;
  const nextPaceKgPerWeek =
    nextGoalDirection === 'maintain' ? 0 : Math.max(Number(input.paceKgPerWeek.toFixed(2)), 0);
  const nextGoalOverrides = normalizeGoalOverrides(input.goalOverrides);
  const nowIso = new Date().toISOString();
  const computedGoals = calculateDailyGoals({
    sex: normalizedProfile.sex,
    age: normalizedProfile.age,
    weightKg: nextWeightKg,
    heightCm: normalizedProfile.heightCm,
    goalDirection: nextGoalDirection,
    paceKgPerWeek: nextPaceKgPerWeek,
    activityLevel: normalizedProfile.activityLevel,
    isHotClimate: normalizedProfile.weather?.isHot ?? false,
  });
  const normalizedComputedGoals = normalizeGoalTargets(computedGoals);
  const nextProfile: UserProfileCurrentDoc = {
    ...normalizedProfile,
    weightKg: nextWeightKg,
    desiredWeightKg: nextDesiredWeightKg,
    goalDirection: nextGoalDirection,
    paceKgPerWeek: nextPaceKgPerWeek,
    lastWeighInAt:
      nextWeightKg !== normalizedProfile.weightKg
        ? nowIso
        : (normalizedProfile.lastWeighInAt ?? nowIso),
    computedGoals: normalizedComputedGoals,
    goalOverrides: nextGoalOverrides,
    goals: buildActiveGoals(normalizedComputedGoals, nextGoalOverrides),
    updatedAt: nowIso,
  };

  await setDoc(
    doc(db, 'users', uid, 'profile', 'current'),
    {
      ...nextProfile,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  if (nextWeightKg !== normalizedProfile.weightKg) {
    const dateKey = getTodayDateKey();
    await setDoc(
      doc(db, 'users', uid, 'weights', dateKey),
      {
        weightKg: nextWeightKg,
        source: 'manual',
        createdAt: serverTimestamp(),
      },
      { merge: true },
    );
    await writeLatestWeightCache(uid, {
      date: dateKey,
      weightKg: nextWeightKg,
      source: 'manual',
      createdAt: nowIso,
    });
  }

  await AsyncStorage.setItem(`${PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(nextProfile));
  return nextProfile;
}
