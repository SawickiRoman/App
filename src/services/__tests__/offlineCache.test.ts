import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getCachedDay,
  getDayCacheKey,
  invalidateCachedDay,
  setCachedDay,
  sweepExpiredDayCaches,
} from '../offlineCache';
import type { UserDayDoc } from '../../types/firestore';

const asyncStorageMock = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

const dayDoc: UserDayDoc = {
  date: '2026-04-23',
  totals: {
    calories: 450,
    proteinGrams: 30,
    fatGrams: 12,
    carbsGrams: 44,
  },
  meals: [
    {
      id: 'meal-1',
      name: 'Breakfast',
      mealType: 'breakfast',
      calories: 450,
      proteinGrams: 30,
      fatGrams: 12,
      carbsGrams: 44,
      grams: 250,
      createdAt: '2026-04-23T07:00:00.000Z',
      source: 'open_food_facts',
      productId: 'product-1',
    },
  ],
  water_ml: 500,
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('offlineCache', () => {
  it('stores and reads a typed day cache by uid and date', async () => {
    await setCachedDay('uid-1', '2026-04-23', dayDoc);

    await expect(getCachedDay('uid-1', '2026-04-23')).resolves.toEqual(dayDoc);
    expect(asyncStorageMock.setItem).toHaveBeenCalledWith(
      'gofit:day:uid-1:2026-04-23',
      expect.stringContaining('"data"'),
    );
  });

  it('normalizes legacy raw day cache payloads from the previous dashboard cache', async () => {
    await AsyncStorage.setItem(
      getDayCacheKey('uid-1', '2026-04-23'),
      JSON.stringify({
        date: '2026-04-23',
        totals: { calories: 300 },
        meals: [],
      }),
    );

    await expect(getCachedDay('uid-1', '2026-04-23')).resolves.toEqual({
      date: '2026-04-23',
      totals: {
        calories: 300,
        proteinGrams: 0,
        fatGrams: 0,
        carbsGrams: 0,
      },
      meals: [],
      water_ml: 0,
    });
  });

  it('invalidates a specific cached day', async () => {
    await setCachedDay('uid-1', '2026-04-23', dayDoc);

    await invalidateCachedDay('uid-1', '2026-04-23');

    await expect(getCachedDay('uid-1', '2026-04-23')).resolves.toBeNull();
    expect(asyncStorageMock.removeItem).toHaveBeenCalledWith('gofit:day:uid-1:2026-04-23');
  });

  it('sweeps day caches older than seven days while preserving recent and unrelated keys', async () => {
    await AsyncStorage.setItem('gofit:day:uid-1:2026-04-15', JSON.stringify(dayDoc));
    await AsyncStorage.setItem('gofit:day:uid-1:2026-04-16', JSON.stringify(dayDoc));
    await AsyncStorage.setItem('gofit:day:uid-1:2026-04-23', JSON.stringify(dayDoc));
    await AsyncStorage.setItem('gofit:weights:uid-1:latest', 'weight');

    await sweepExpiredDayCaches(new Date('2026-04-23T12:00:00.000Z'));

    expect(asyncStorageMock.removeItem).toHaveBeenCalledTimes(1);
    expect(asyncStorageMock.removeItem).toHaveBeenCalledWith('gofit:day:uid-1:2026-04-15');
    await expect(AsyncStorage.getItem('gofit:day:uid-1:2026-04-16')).resolves.not.toBeNull();
    await expect(AsyncStorage.getItem('gofit:weights:uid-1:latest')).resolves.toBe('weight');
  });
});
