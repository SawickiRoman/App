import * as Firestore from 'firebase/firestore';
import { addMealToDay, addPremadeDishMealToDay } from '../dayMeals';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const mockDoc = Firestore.doc as jest.Mock;
const mockRunTransaction = Firestore.runTransaction as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockDoc.mockReturnValue({ path: 'users/uid-1/days/2026-04-13' });
});

describe('dayMeals', () => {
  it('adds an Open Food Facts meal into an existing day doc', async () => {
    const transaction = {
      get: jest.fn().mockResolvedValue({
        exists: () => true,
        data: () => ({
          date: '2026-04-13',
          totals: {
            calories: 120,
            proteinGrams: 10,
            fatGrams: 4,
            carbsGrams: 16,
          },
          meals: [{ id: 'existing-meal', calories: 120 }],
          water_ml: 500,
        }),
      }),
      set: jest.fn(),
    };
    mockRunTransaction.mockImplementation(async (_db, updateFn) => updateFn(transaction));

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
    expect(transaction.set).toHaveBeenCalledWith(
      { path: 'users/uid-1/days/2026-04-13' },
      expect.objectContaining({
        totals: {
          calories: 310,
          proteinGrams: 22,
          fatGrams: 10,
          carbsGrams: 37,
        },
        meals: expect.arrayContaining([expect.objectContaining({ id: 'existing-meal' }), meal]),
      }),
      { merge: true },
    );
  });

  it('adds a premade dish meal into an empty day doc', async () => {
    const transaction = {
      get: jest.fn().mockResolvedValue({
        exists: () => false,
      }),
      set: jest.fn(),
    };
    mockRunTransaction.mockImplementation(async (_db, updateFn) => updateFn(transaction));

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
    expect(transaction.set).toHaveBeenCalledWith(
      { path: 'users/uid-1/days/2026-04-13' },
      expect.objectContaining({
        date: '2026-04-13',
        totals: {
          calories: 514,
          proteinGrams: 26,
          fatGrams: 11,
          carbsGrams: 79,
        },
        meals: [meal],
      }),
      { merge: true },
    );
  });
});
