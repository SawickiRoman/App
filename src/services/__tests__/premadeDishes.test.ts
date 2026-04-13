import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import {
  calculatePremadeDishTotals,
  deletePremadeDish,
  getPremadeDishesWithCache,
  refreshPremadeDishesCache,
  savePremadeDish,
} from '../premadeDishes';
import type { PremadeDishIngredient } from '../../types/firestore';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  deleteDoc: jest.fn(),
  doc: jest.fn(),
  getDocs: jest.fn(),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
  setDoc: jest.fn(),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const asyncStorageMock = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockCollection = Firestore.collection as jest.Mock;
const mockDeleteDoc = Firestore.deleteDoc as jest.Mock;
const mockDoc = Firestore.doc as jest.Mock;
const mockGetDocs = Firestore.getDocs as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;

const sampleIngredients: PremadeDishIngredient[] = [
  {
    id: 'ingredient-1',
    source: 'manual',
    name: 'Oats',
    grams: 100,
    nutritionPer100g: {
      calories: 389,
      proteinGrams: 17,
      fatGrams: 7,
      carbsGrams: 66,
    },
  },
  {
    id: 'ingredient-2',
    source: 'manual',
    name: 'Milk',
    grams: 250,
    nutritionPer100g: {
      calories: 50,
      proteinGrams: 3.4,
      fatGrams: 1.5,
      carbsGrams: 5,
    },
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  asyncStorageMock.getItem.mockResolvedValue(null);
  asyncStorageMock.setItem.mockResolvedValue();
  asyncStorageMock.removeItem.mockResolvedValue();
});

describe('premadeDishes', () => {
  it('computes dish totals from ingredient grams', () => {
    expect(calculatePremadeDishTotals(sampleIngredients)).toEqual({
      grams: 350,
      calories: 514,
      proteinGrams: 26,
      fatGrams: 11,
      carbsGrams: 79,
    });
  });

  it('refreshes the premade dishes cache from Firestore and sorts by name', async () => {
    mockCollection.mockReturnValueOnce({ path: 'users/uid-1/premadeDishes' });
    mockGetDocs.mockResolvedValueOnce({
      docs: [
        {
          id: 'dish-2',
          data: () => ({
            name: 'Z Bowl',
            ingredients: sampleIngredients,
            totals: calculatePremadeDishTotals(sampleIngredients),
            createdAt: 'created-z',
            updatedAt: 'updated-z',
          }),
        },
        {
          id: 'dish-1',
          data: () => ({
            name: 'A Bowl',
            ingredients: [sampleIngredients[0]],
            totals: calculatePremadeDishTotals([sampleIngredients[0]]),
            createdAt: 'created-a',
            updatedAt: 'updated-a',
          }),
        },
      ],
    });

    await expect(refreshPremadeDishesCache('uid-1')).resolves.toEqual([
      expect.objectContaining({ id: 'dish-1', name: 'A Bowl' }),
      expect.objectContaining({ id: 'dish-2', name: 'Z Bowl' }),
    ]);

    expect(asyncStorageMock.setItem).toHaveBeenCalledWith(
      'gofit:premadeDishes:uid-1',
      expect.stringContaining('"name":"A Bowl"'),
    );
  });

  it('returns cached premade dishes immediately and refreshes in the background', async () => {
    asyncStorageMock.getItem.mockResolvedValueOnce(
      JSON.stringify([
        {
          id: 'cached-dish',
          name: 'Cached Bowl',
          ingredients: [sampleIngredients[0]],
          totals: calculatePremadeDishTotals([sampleIngredients[0]]),
          createdAt: 'created',
          updatedAt: 'updated',
        },
      ]),
    );
    mockCollection.mockReturnValueOnce({ path: 'users/uid-1/premadeDishes' });
    mockGetDocs.mockResolvedValueOnce({ docs: [] });

    await expect(getPremadeDishesWithCache('uid-1')).resolves.toEqual([
      expect.objectContaining({ id: 'cached-dish', name: 'Cached Bowl' }),
    ]);

    expect(mockGetDocs).toHaveBeenCalled();
  });

  it('saves a premade dish, recalculates totals, and invalidates cache', async () => {
    const collectionRef = { path: 'users/uid-1/premadeDishes' };
    const dishRef = { id: 'dish-1', path: 'users/uid-1/premadeDishes/dish-1' };
    mockCollection.mockReturnValueOnce(collectionRef);
    mockDoc.mockReturnValueOnce(dishRef);
    mockSetDoc.mockResolvedValueOnce(undefined);

    await expect(
      savePremadeDish('uid-1', {
        name: '  Automation Meal  ',
        ingredients: [{ ...sampleIngredients[0], grams: 99.7 }],
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'dish-1',
        name: 'Automation Meal',
        totals: {
          grams: 100,
          calories: 389,
          proteinGrams: 17,
          fatGrams: 7,
          carbsGrams: 66,
        },
      }),
    );

    expect(mockSetDoc).toHaveBeenCalledWith(
      dishRef,
      expect.objectContaining({
        name: 'Automation Meal',
        ingredients: [expect.objectContaining({ grams: 100 })],
        totals: {
          grams: 100,
          calories: 389,
          proteinGrams: 17,
          fatGrams: 7,
          carbsGrams: 66,
        },
      }),
      { merge: true },
    );
    expect(asyncStorageMock.removeItem).toHaveBeenCalledWith('gofit:premadeDishes:uid-1');
  });

  it('deletes a premade dish and invalidates cache', async () => {
    const dishRef = { path: 'users/uid-1/premadeDishes/dish-1' };
    mockDoc.mockReturnValueOnce(dishRef);
    mockDeleteDoc.mockResolvedValueOnce(undefined);

    await deletePremadeDish('uid-1', 'dish-1');

    expect(mockDeleteDoc).toHaveBeenCalledWith(dishRef);
    expect(asyncStorageMock.removeItem).toHaveBeenCalledWith('gofit:premadeDishes:uid-1');
  });
});
