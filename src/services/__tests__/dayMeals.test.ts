import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import { addMealToDay, addMealsToDay, addPremadeDishMealToDay } from '../dayMeals';
import { getCachedDay, setCachedDay } from '../offlineCache';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  setDoc: jest.fn(),
  arrayUnion: jest.fn((...values) => ({
    __op: 'arrayUnion',
    value: values.length === 1 ? values[0] : values,
  })),
  increment: jest.fn((value) => ({ __op: 'increment', value })),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const mockDoc = Firestore.doc as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;
const mockArrayUnion = Firestore.arrayUnion as jest.Mock;
const mockIncrement = Firestore.increment as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockDoc.mockReturnValue({ path: 'users/uid-1/days/2026-04-13' });
  mockArrayUnion.mockImplementation((...values) => ({
    __op: 'arrayUnion',
    value: values.length === 1 ? values[0] : values,
  }));
  mockIncrement.mockImplementation((value) => ({ __op: 'increment', value }));
});

describe('dayMeals', () => {
  it('adds an Open Food Facts meal into an existing day doc', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const meal = await addMealToDay({
      uid: 'uid-1',
      dateKey: '2026-04-13',
      mealType: 'breakfast',
      productId: '5901234123457',
      name: 'Protein Bar',
      grams: 50,
      nutritionPer100g: {
        calories: 380,
        proteinGrams: 24,
        fatGrams: 11,
        carbsGrams: 41,
      },
    });

    expect(meal).toEqual(
      expect.objectContaining({
        productId: '5901234123457',
        source: 'open_food_facts',
        mealType: 'breakfast',
        grams: 50,
        calories: 190,
        proteinGrams: 12,
        fatGrams: 6,
        carbsGrams: 21,
      }),
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/days/2026-04-13' },
      {
        date: '2026-04-13',
        water_ml: { __op: 'increment', value: 0 },
        meals: { __op: 'arrayUnion', value: meal },
        totals: {
          calories: { __op: 'increment', value: 190 },
          proteinGrams: { __op: 'increment', value: 12 },
          fatGrams: { __op: 'increment', value: 6 },
          carbsGrams: { __op: 'increment', value: 21 },
        },
        updatedAt: 'TIMESTAMP',
      },
      { merge: true },
    );
  });

  it('adds a liquid meal with milliliter serving fields and scaled nutrition totals', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const meal = await addMealToDay({
      uid: 'uid-1',
      dateKey: '2026-04-13',
      mealType: 'snack',
      productId: 'drink-1',
      name: 'Orange Juice',
      grams: 250,
      servingAmount: 250,
      servingUnit: 'ml',
      nutritionPer100g: {
        calories: 45,
        proteinGrams: 0.7,
        fatGrams: 0.1,
        carbsGrams: 10.4,
      },
    });

    expect(meal).toEqual(
      expect.objectContaining({
        productId: 'drink-1',
        source: 'open_food_facts',
        mealType: 'snack',
        grams: 250,
        servingAmount: 250,
        servingUnit: 'ml',
        calories: 113,
        proteinGrams: 2,
        fatGrams: 0,
        carbsGrams: 26,
      }),
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/days/2026-04-13' },
      expect.objectContaining({
        meals: { __op: 'arrayUnion', value: meal },
        totals: {
          calories: { __op: 'increment', value: 113 },
          proteinGrams: { __op: 'increment', value: 2 },
          fatGrams: { __op: 'increment', value: 0 },
          carbsGrams: { __op: 'increment', value: 26 },
        },
      }),
      { merge: true },
    );
  });

  it('adds a premade dish meal into an empty day doc', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const meal = await addPremadeDishMealToDay({
      uid: 'uid-1',
      dateKey: '2026-04-13',
      mealType: 'dinner',
      dishId: 'dish-1',
      dish: {
        name: 'Automation Meal',
        ingredients: [],
        totals: {
          grams: 350,
          calories: 514,
          proteinGrams: 26,
          fatGrams: 11,
          carbsGrams: 79,
        },
        createdAt: 'created',
        updatedAt: 'updated',
      },
    });

    expect(meal).toEqual(
      expect.objectContaining({
        productId: 'dish-1',
        source: 'premade',
        mealType: 'dinner',
        grams: 350,
        calories: 514,
        proteinGrams: 26,
        fatGrams: 11,
        carbsGrams: 79,
      }),
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/days/2026-04-13' },
      {
        date: '2026-04-13',
        water_ml: { __op: 'increment', value: 0 },
        totals: {
          calories: { __op: 'increment', value: 514 },
          proteinGrams: { __op: 'increment', value: 26 },
          fatGrams: { __op: 'increment', value: 11 },
          carbsGrams: { __op: 'increment', value: 79 },
        },
        meals: { __op: 'arrayUnion', value: meal },
        updatedAt: 'TIMESTAMP',
      },
      { merge: true },
    );
  });

  it('refreshes the offline day cache after a successful meal write', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);
    await setCachedDay('uid-1', '2026-04-13', {
      date: '2026-04-13',
      totals: {
        calories: 100,
        proteinGrams: 5,
        fatGrams: 2,
        carbsGrams: 15,
      },
      meals: [],
      water_ml: 250,
    });

    const meal = await addMealToDay({
      uid: 'uid-1',
      dateKey: '2026-04-13',
      mealType: 'lunch',
      productId: 'cache-product',
      name: 'Cached Lunch',
      grams: 100,
      nutritionPer100g: {
        calories: 220,
        proteinGrams: 14,
        fatGrams: 7,
        carbsGrams: 24,
      },
    });

    await expect(getCachedDay('uid-1', '2026-04-13')).resolves.toEqual({
      date: '2026-04-13',
      totals: {
        calories: 320,
        proteinGrams: 19,
        fatGrams: 9,
        carbsGrams: 39,
      },
      meals: [meal],
      water_ml: 250,
    });
  });

  it('adds multiple speech-selected food meals with one day write and one cache refresh', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);
    await setCachedDay('uid-1', '2026-04-13', {
      date: '2026-04-13',
      totals: {
        calories: 10,
        proteinGrams: 1,
        fatGrams: 1,
        carbsGrams: 1,
      },
      meals: [],
      water_ml: 0,
    });

    const meals = await addMealsToDay({
      uid: 'uid-1',
      dateKey: '2026-04-13',
      meals: [
        {
          mealType: 'lunch',
          productId: 'gofit-rice',
          source: 'curated_food',
          name: 'Rice',
          brand: null,
          imageUrl: null,
          grams: 200,
          nutritionPer100g: {
            calories: 130,
            proteinGrams: 2.7,
            fatGrams: 0.3,
            carbsGrams: 28,
          },
        },
        {
          mealType: 'lunch',
          productId: 'local-bread',
          source: 'local_food',
          name: 'Bread',
          brand: null,
          imageUrl: null,
          grams: 100,
          nutritionPer100g: {
            calories: 250,
            proteinGrams: 9,
            fatGrams: 3,
            carbsGrams: 49,
          },
        },
      ],
    });

    expect(meals).toEqual([
      expect.objectContaining({
        productId: 'gofit-rice',
        source: 'curated_food',
        grams: 200,
        calories: 260,
        proteinGrams: 5,
        fatGrams: 1,
        carbsGrams: 56,
      }),
      expect.objectContaining({
        productId: 'local-bread',
        source: 'local_food',
        grams: 100,
        calories: 250,
        proteinGrams: 9,
        fatGrams: 3,
        carbsGrams: 49,
      }),
    ]);
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/days/2026-04-13' },
      {
        date: '2026-04-13',
        water_ml: { __op: 'increment', value: 0 },
        meals: { __op: 'arrayUnion', value: meals },
        totals: {
          calories: { __op: 'increment', value: 510 },
          proteinGrams: { __op: 'increment', value: 14 },
          fatGrams: { __op: 'increment', value: 4 },
          carbsGrams: { __op: 'increment', value: 105 },
        },
        updatedAt: 'TIMESTAMP',
      },
      { merge: true },
    );
    await expect(getCachedDay('uid-1', '2026-04-13')).resolves.toEqual({
      date: '2026-04-13',
      totals: {
        calories: 520,
        proteinGrams: 15,
        fatGrams: 5,
        carbsGrams: 106,
      },
      meals,
      water_ml: 0,
    });
  });

  it('adds ordinary foods and scaled premade dishes in one batch', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const meals = await addMealsToDay({
      uid: 'uid-1',
      dateKey: '2026-04-13',
      meals: [
        {
          mealType: 'dinner',
          productId: 'gofit-rice',
          source: 'curated_food',
          name: 'Rice',
          brand: null,
          imageUrl: null,
          grams: 100,
          nutritionPer100g: {
            calories: 130,
            proteinGrams: 3,
            fatGrams: 0,
            carbsGrams: 28,
          },
        },
        {
          mealType: 'dinner',
          source: 'premade',
          dishId: 'dish-1',
          grams: 700,
          dish: {
            name: 'Chicken Bowl',
            ingredients: [],
            totals: {
              grams: 350,
              calories: 500,
              proteinGrams: 40,
              fatGrams: 12,
              carbsGrams: 55,
            },
            createdAt: 'created',
            updatedAt: 'updated',
          },
        },
      ],
    });

    expect(meals).toEqual([
      expect.objectContaining({ source: 'curated_food', grams: 100, calories: 130 }),
      expect.objectContaining({
        source: 'premade',
        productId: 'dish-1',
        grams: 700,
        calories: 1000,
        proteinGrams: 80,
        fatGrams: 24,
        carbsGrams: 110,
      }),
    ]);
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
  });
});
