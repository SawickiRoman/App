import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import {
  DAILY_MENU_CATALOG_CACHE_KEY,
  DAILY_MENU_CATALOG_VERSION,
  getDailyMenuCatalogWithCache,
  refreshDailyMenuCatalogCache,
} from '../dailyMenuCatalog';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn((collectionRef) => ({ collectionRef })),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const mockCollection = Firestore.collection as jest.Mock;
const mockGetDocs = Firestore.getDocs as jest.Mock;

const validDishDoc = {
  name: 'Chicken Rice Bowl',
  category: 'Lunch',
  nutritionPer100g: { calories: 170, proteinGrams: 15, fatGrams: 4, carbsGrams: 20 },
  ingredients: [
    { name: 'Chicken breast', quantityText: '120 g' },
    { name: 'Rice', quantityText: '80 g' },
  ],
  source: 'food-com',
  sourceRecipeId: '123',
  hasIngredientWeights: false,
  dataVersion: 1,
  updatedAt: '2026-07-09T08:00:00.000Z',
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockCollection.mockReturnValue({ path: 'dailyMenuDishes' });
});

describe('dailyMenuCatalog', () => {
  it('refreshes the Firebase catalog, validates documents, sorts by name, and caches it with a version', async () => {
    mockGetDocs.mockResolvedValueOnce({
      docs: [
        { id: 'z-invalid', data: () => ({ ...validDishDoc, nutritionPer100g: null }) },
        { id: 'b-dish', data: () => ({ ...validDishDoc, name: 'Z Bowl' }) },
        { id: 'a-dish', data: () => ({ ...validDishDoc, name: 'A Bowl' }) },
      ],
    });

    await expect(refreshDailyMenuCatalogCache()).resolves.toEqual([
      expect.objectContaining({ id: 'a-dish', name: 'A Bowl' }),
      expect.objectContaining({ id: 'b-dish', name: 'Z Bowl' }),
    ]);

    expect(mockCollection).toHaveBeenCalledWith({}, 'dailyMenuDishes');
    await expect(AsyncStorage.getItem(DAILY_MENU_CATALOG_CACHE_KEY)).resolves.toContain(
      `"version":${DAILY_MENU_CATALOG_VERSION}`,
    );
  });

  it('returns a cached catalog immediately and refreshes Firebase in the background', async () => {
    await AsyncStorage.setItem(
      DAILY_MENU_CATALOG_CACHE_KEY,
      JSON.stringify({
        version: DAILY_MENU_CATALOG_VERSION,
        dishes: [{ id: 'cached-dish', ...validDishDoc, name: 'Cached Dish' }],
      }),
    );
    mockGetDocs.mockResolvedValueOnce({ docs: [] });

    await expect(getDailyMenuCatalogWithCache()).resolves.toEqual([
      expect.objectContaining({ id: 'cached-dish', name: 'Cached Dish' }),
    ]);

    expect(mockGetDocs).toHaveBeenCalled();
  });

  it('falls back to the curated ingredient seed when Firebase fails and no cache exists', async () => {
    mockGetDocs.mockRejectedValueOnce(new Error('offline'));

    const catalog = await getDailyMenuCatalogWithCache();

    expect(catalog.length).toBeGreaterThan(0);
    expect(catalog.every((dish) => dish.ingredients && dish.ingredients.length > 0)).toBe(true);
    expect(
      catalog.every((dish) =>
        dish.ingredients?.every((ingredient) => ingredient.quantityText.trim().length > 0),
      ),
    ).toBe(true);
    expect(catalog.map((dish) => dish.id)).not.toContain('oatmeal-with-milk');
  });
});
