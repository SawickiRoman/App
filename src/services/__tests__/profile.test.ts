import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import {
  refreshCurrentProfileCache,
  saveOnboardingProfile,
  updateCurrentProfileGoals,
} from '../profile';
import type { UserProfileCurrentDoc } from '../../types/firestore';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  deleteField: jest.fn(() => 'DELETE_FIELD'),
  getDoc: jest.fn(),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

jest.mock('../settings', () => ({
  ensureUserSettings: jest.fn(),
}));

jest.mock('../auth', () => ({
  patchUserProfileCache: jest.fn(),
}));

const mockDoc = Firestore.doc as jest.Mock;
const mockGetDoc = Firestore.getDoc as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;

const baseProfile: UserProfileCurrentDoc = {
  sex: 'male',
  age: 35,
  weightKg: 82,
  startingWeightKg: 84,
  desiredWeightKg: 78,
  heightCm: 180,
  goalDirection: 'lose',
  paceKgPerWeek: 0.5,
  activityLevel: 'moderate',
  lastWeighInAt: '2026-04-10',
  goals: {
    calories: 2200,
    proteinGrams: 150,
    fatGrams: 70,
    carbsGrams: 240,
    waterMl: 2600,
  },
  computedGoals: {
    calories: 2200,
    proteinGrams: 150,
    fatGrams: 70,
    carbsGrams: 240,
    waterMl: 2600,
  },
  goalOverrides: {
    calories: null,
    proteinGrams: null,
    fatGrams: null,
    carbsGrams: null,
  },
  updatedAt: '2026-04-10T10:00:00.000Z',
};

describe('profile service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-04-24T12:00:00.000Z'));
    mockDoc.mockImplementation((_db, ...path: string[]) => ({ path: path.join('/') }));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('writes a dated weight history entry when the current profile weight changes', async () => {
    await updateCurrentProfileGoals('uid-1', baseProfile, {
      weightKg: 81.46,
      desiredWeightKg: 78,
      goalDirection: 'lose',
      paceKgPerWeek: 0.5,
    });

    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/weights/2026-04-24' },
      {
        weightKg: 81.5,
        source: 'manual',
        createdAt: 'TIMESTAMP',
      },
      { merge: true },
    );
    await expect(AsyncStorage.getItem('gofit:weights:uid-1:latest')).resolves.toContain(
      '"weightKg":81.5',
    );
  });

  it('saveOnboardingProfile creates an initial weight entry in the weights subcollection', async () => {
    mockSetDoc.mockResolvedValue(undefined);

    await saveOnboardingProfile('uid-1', {
      sex: 'male',
      age: 35,
      weightKg: 82,
      heightCm: 180,
      goalDirection: 'lose',
      paceKgPerWeek: 0.5,
      activityLevel: 'moderate',
      goals: {
        calories: 2200,
        proteinGrams: 150,
        fatGrams: 70,
        carbsGrams: 240,
        waterMl: 2600,
      },
    });

    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/weights/2026-04-24' },
      { weightKg: 82, source: 'manual', createdAt: 'TIMESTAMP' },
      { merge: true },
    );
    await expect(AsyncStorage.getItem('gofit:weights:uid-1:latest')).resolves.toContain(
      '"weightKg":82',
    );
  });

  it('removes legacy weather data and restores the base water goal during remote refresh', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        ...baseProfile,
        goals: { ...baseProfile.goals, waterMl: 3600 },
        computedGoals: { ...baseProfile.computedGoals, waterMl: 3600 },
        weather: {
          tempC: 32,
          isHot: true,
          locationName: 'Warsaw',
          adjustedWaterMl: 3600,
          updatedAt: '2026-04-24T10:00:00.000Z',
        },
      }),
    });

    const result = await refreshCurrentProfileCache('uid-1');

    expect(result?.computedGoals?.waterMl).toBe(3300);
    expect(result?.goals.waterMl).toBe(3300);
    expect(result).not.toHaveProperty('weather');
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/profile/current' },
      expect.objectContaining({
        computedGoals: expect.objectContaining({ waterMl: 3300 }),
        goals: expect.objectContaining({ waterMl: 3300 }),
        weather: 'DELETE_FIELD',
        updatedAt: 'TIMESTAMP',
      }),
      { merge: true },
    );
    await expect(AsyncStorage.getItem('gofit:profile:uid-1')).resolves.not.toContain('"weather"');
  });
});
