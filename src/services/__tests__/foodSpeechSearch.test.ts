import { resolveFoodSpeechItems } from '../foodSpeechSearch';
import { searchCurated } from '../curatedFoods';
import { search as searchLocalFoods } from '../localFoodIndex';
import { searchFoods } from '../openFoodFacts';
import type { OpenFoodFactsFood } from '../openFoodFacts';
import { parseFoodSpeechTranscript } from '../foodSpeechParser';

jest.mock('../curatedFoods', () => ({
  searchCurated: jest.fn(),
}));

jest.mock('../localFoodIndex', () => ({
  search: jest.fn(),
}));

jest.mock('../openFoodFacts', () => ({
  searchFoods: jest.fn(),
}));

const curatedFood: OpenFoodFactsFood = {
  id: 'gofit-rice',
  name: 'Rice',
  brand: null,
  imageUrl: null,
  nutritionPer100g: {
    calories: 130,
    proteinGrams: 2.7,
    fatGrams: 0.3,
    carbsGrams: 28,
  },
  isSelectable: true,
  classification: 'food',
};

const localFood: OpenFoodFactsFood = {
  ...curatedFood,
  id: 'local-rice',
  name: 'My Rice',
};

const brandedFood: OpenFoodFactsFood = {
  ...curatedFood,
  id: 'off-1',
  name: 'Activia Yogurt',
  brand: 'Activia',
};

describe('foodSpeechSearch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('searches curated and local foods without calling OpenFoodFacts when no brand is present', async () => {
    (searchCurated as jest.Mock).mockReturnValue([curatedFood]);
    (searchLocalFoods as jest.Mock).mockResolvedValue([localFood]);
    (searchFoods as jest.Mock).mockResolvedValue([]);

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '200 g rice',
          query: 'rice',
          grams: 200,
          brand: null,
          warnings: [],
        },
      ],
      { language: 'en', mealType: 'lunch', hourOfDay: 12 },
    );

    expect(searchFoods).toHaveBeenCalledWith('rice', 'en');
    expect(searchCurated).toHaveBeenCalledWith('rice', 'en');
    expect(searchLocalFoods).toHaveBeenCalledWith('rice', {
      mealType: 'lunch',
      hourOfDay: 12,
    });
    expect(resolved.matches.map((match) => match.source)).toEqual(['local_food', 'curated_food']);
    expect(resolved.selectedMatch?.food).toEqual(localFood);
  });

  it('searches OpenFoodFacts only when a brand is present', async () => {
    (searchFoods as jest.Mock).mockResolvedValue([brandedFood]);

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '150 g yogurt brand activia',
          query: 'yogurt',
          grams: 150,
          brand: 'activia',
          warnings: [],
        },
      ],
      { language: 'en' },
    );

    expect(searchFoods).toHaveBeenCalledWith('yogurt activia', 'en');
    expect(searchCurated).not.toHaveBeenCalled();
    expect(searchLocalFoods).not.toHaveBeenCalled();
    expect(resolved.matches).toEqual([
      {
        food: brandedFood,
        source: 'open_food_facts',
      },
    ]);
  });

  it('uses a cleaned spoken-count product query for OpenFoodFacts lookup', async () => {
    const bigMacFood: OpenFoodFactsFood = {
      ...curatedFood,
      id: 'off-big-mac',
      name: 'Big Mac',
      brand: 'McDonald’s',
    };
    (searchCurated as jest.Mock).mockReturnValue([]);
    (searchLocalFoods as jest.Mock).mockResolvedValue([]);
    (searchFoods as jest.Mock).mockResolvedValue([bigMacFood]);

    const [resolved] = await resolveFoodSpeechItems(parseFoodSpeechTranscript('One big Mac', 'en').items, {
      language: 'en',
    });

    expect(searchFoods).toHaveBeenCalledWith('big Mac', 'en');
    expect(resolved.status).toBe('matched');
    expect(resolved.selectedMatch).toEqual({
      food: bigMacFood,
      source: 'open_food_facts',
    });
  });

  it('falls back to English OpenFoodFacts search for Latin product queries in localized app languages', async () => {
    const bigMacFood: OpenFoodFactsFood = {
      ...curatedFood,
      id: 'off-big-mac',
      name: 'Big Mac',
      brand: 'McDonald’s',
    };
    (searchCurated as jest.Mock).mockReturnValue([]);
    (searchLocalFoods as jest.Mock).mockResolvedValue([]);
    (searchFoods as jest.Mock).mockImplementation((query: string, language?: string) => {
      if (query === 'Big Mac' && language === 'ru') {
        return Promise.resolve([]);
      }

      if (query === 'Big Mac' && language === 'en') {
        return Promise.resolve([bigMacFood]);
      }

      return Promise.resolve([]);
    });

    const [resolved] = await resolveFoodSpeechItems(
      parseFoodSpeechTranscript('One Big Mac', 'ru').items,
      { language: 'ru' },
    );

    expect(searchFoods).toHaveBeenCalledWith('Big Mac', 'ru');
    expect(searchFoods).toHaveBeenCalledWith('Big Mac', 'en');
    expect(resolved.status).toBe('matched');
    expect(resolved.selectedMatch).toEqual({
      food: bigMacFood,
      source: 'open_food_facts',
    });
  });

  it('keeps local search results when OpenFoodFacts generic lookup fails', async () => {
    (searchCurated as jest.Mock).mockReturnValue([curatedFood]);
    (searchLocalFoods as jest.Mock).mockResolvedValue([localFood]);
    (searchFoods as jest.Mock).mockRejectedValue(new Error('network'));

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '200 g rice',
          query: 'rice',
          grams: 200,
          brand: null,
          warnings: [],
        },
      ],
      { language: 'en', mealType: 'lunch', hourOfDay: 12 },
    );

    expect(resolved.status).toBe('matched');
    expect(resolved.matches.map((match) => match.source)).toEqual(['local_food', 'curated_food']);
    expect(resolved.selectedMatch?.food).toEqual(localFood);
  });

  it('ranks exact OpenFoodFacts brand matches above local and curated generic matches', async () => {
    const exactBrandedFood: OpenFoodFactsFood = {
      ...curatedFood,
      id: 'off-exact',
      name: 'Rice',
      brand: 'Exact Brand',
    };
    (searchCurated as jest.Mock).mockReturnValue([curatedFood]);
    (searchLocalFoods as jest.Mock).mockResolvedValue([localFood]);
    (searchFoods as jest.Mock).mockResolvedValue([exactBrandedFood]);

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '200 g rice',
          query: 'rice',
          grams: 200,
          brand: null,
          warnings: [],
        },
      ],
      { language: 'en', mealType: 'lunch', hourOfDay: 12 },
    );

    expect(resolved.matches[0]).toEqual({
      food: exactBrandedFood,
      source: 'open_food_facts',
    });
    expect(resolved.selectedMatch?.food).toEqual(exactBrandedFood);
  });

  it('does not fallback to built-in foods when a brand API lookup fails', async () => {
    (searchFoods as jest.Mock).mockRejectedValue(new Error('network'));

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '150 g yogurt brand activia',
          query: 'yogurt',
          grams: 150,
          brand: 'activia',
          warnings: [],
        },
      ],
      { language: 'en' },
    );

    expect(searchCurated).not.toHaveBeenCalled();
    expect(searchLocalFoods).not.toHaveBeenCalled();
    expect(resolved.status).toBe('unmatched');
    expect(resolved.matches).toEqual([]);
  });

  it('dedupes local and curated matches by food id', async () => {
    (searchLocalFoods as jest.Mock).mockResolvedValue([curatedFood]);
    (searchCurated as jest.Mock).mockReturnValue([{ ...curatedFood, name: 'Rice Duplicate' }]);

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '100 g rice',
          query: 'rice',
          grams: 100,
          brand: null,
          warnings: [],
        },
      ],
      { language: 'en' },
    );

    expect(resolved.matches).toHaveLength(1);
    expect(resolved.matches[0]).toEqual({
      food: curatedFood,
      source: 'local_food',
    });
  });
});
