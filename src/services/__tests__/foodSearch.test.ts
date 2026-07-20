import { searchCurated } from '../curatedFoods';
import { searchFood } from '../foodSearch';
import { search as searchLocalFoods } from '../localFoodIndex';
import { OpenFoodFactsError, searchFoods, type OpenFoodFactsFood } from '../openFoodFacts';

jest.mock('../curatedFoods', () => ({
  searchCurated: jest.fn(),
}));

jest.mock('../localFoodIndex', () => ({
  search: jest.fn(),
}));

jest.mock('../openFoodFacts', () => ({
  ...jest.requireActual('../openFoodFacts'),
  searchFoods: jest.fn(),
}));

const baseFood: OpenFoodFactsFood = {
  id: 'food-1',
  name: 'Chicken breast',
  brand: null,
  imageUrl: null,
  nutritionPer100g: {
    calories: 165,
    proteinGrams: 31,
    fatGrams: 3.6,
    carbsGrams: 0,
  },
  isSelectable: true,
  classification: 'food',
};

describe('foodSearch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('orders local, curated, and Open Food Facts results and keeps the highest-priority duplicate', async () => {
    const localFood = { ...baseFood, id: 'local-chicken', name: 'My chicken breast' };
    const curatedFood = { ...baseFood, id: 'gofit-chicken', name: 'Chicken breast' };
    const duplicateOpenFoodFactsFood = { ...baseFood, id: 'off-chicken', name: 'chicken breast' };
    const openFoodFactsFood = { ...baseFood, id: 'off-chicken-soup', name: 'Chicken soup' };

    (searchLocalFoods as jest.Mock).mockResolvedValue([localFood]);
    (searchCurated as jest.Mock).mockReturnValue([curatedFood]);
    (searchFoods as jest.Mock).mockResolvedValue([duplicateOpenFoodFactsFood, openFoodFactsFood]);

    const response = await searchFood('chicken', {
      language: 'en',
      mealType: 'lunch',
      hourOfDay: 12,
    });

    expect(searchLocalFoods).toHaveBeenCalledWith('chicken', {
      mealType: 'lunch',
      hourOfDay: 12,
    });
    expect(searchCurated).toHaveBeenCalledWith('chicken', 'en');
    expect(searchFoods).toHaveBeenCalledWith('chicken', 'en');
    expect(response.results.map(({ id, source }) => ({ id, source }))).toEqual([
      { id: 'local-chicken', source: 'local_food' },
      { id: 'gofit-chicken', source: 'curated_food' },
      { id: 'off-chicken-soup', source: 'open_food_facts' },
    ]);
    expect(response.error).toBeNull();
  });

  it('retains local and curated results without a false network error when Open Food Facts fails', async () => {
    (searchLocalFoods as jest.Mock).mockResolvedValue([
      { ...baseFood, id: 'local-chicken', name: 'My chicken breast' },
    ]);
    (searchCurated as jest.Mock).mockReturnValue([{ ...baseFood, id: 'gofit-chicken' }]);
    (searchFoods as jest.Mock).mockRejectedValue(new OpenFoodFactsError('network', 'offline'));

    const response = await searchFood('chicken', { language: 'en' });

    expect(response.results.map((result) => result.source)).toEqual(['local_food', 'curated_food']);
    expect(response.error).toBeNull();
    expect(response.sourceStatuses.open_food_facts).toEqual({
      status: 'failed',
      resultCount: 0,
      error: 'network',
    });
  });

  it('reports a network error when every source has no fallback result and Open Food Facts fails', async () => {
    (searchLocalFoods as jest.Mock).mockResolvedValue([]);
    (searchCurated as jest.Mock).mockReturnValue([]);
    (searchFoods as jest.Mock).mockRejectedValue(new OpenFoodFactsError('network', 'offline'));

    await expect(searchFood('chicken', { language: 'en' })).resolves.toMatchObject({
      results: [],
      error: 'network',
      sourceStatuses: {
        local_food: { status: 'success', resultCount: 0, error: null },
        curated_food: { status: 'success', resultCount: 0, error: null },
        open_food_facts: { status: 'failed', resultCount: 0, error: 'network' },
      },
    });
  });
});
