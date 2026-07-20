import { resolveFoodSpeechItems } from '../foodSpeechSearch';
import { searchCurated } from '../curatedFoods';
import { search as searchLocalFoods } from '../localFoodIndex';
import { searchFoods } from '../openFoodFacts';
import type { OpenFoodFactsFood } from '../openFoodFacts';
import { parseFoodSpeechTranscript } from '../foodSpeechParser';
import type { PremadeDishRecord } from '../premadeDishes';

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

const premadeDish: PremadeDishRecord = {
  id: 'dish-1',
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
          quantity: { kind: 'grams', grams: 200 },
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
    expect(resolved.selectedMatch).toEqual({ food: localFood, source: 'local_food' });
  });

  it('searches OpenFoodFacts only when a brand is present', async () => {
    (searchFoods as jest.Mock).mockResolvedValue([brandedFood]);

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '150 g yogurt brand activia',
          query: 'yogurt',
          quantity: { kind: 'grams', grams: 150 },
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

    const [resolved] = await resolveFoodSpeechItems(
      parseFoodSpeechTranscript('One big Mac', 'en').items,
      {
        language: 'en',
      },
    );

    expect(searchFoods).toHaveBeenCalledWith('big Mac', 'en');
    expect(resolved.status).toBe('matched');
    expect(resolved.selectedMatch).toEqual({
      food: bigMacFood,
      source: 'open_food_facts',
    });
  });

  it('resolves separately cleaned Hebrew quantified items without polluted searches', async () => {
    const chickenFood = { ...curatedFood, id: 'he-chicken', name: 'עוף' };
    const riceFood = { ...curatedFood, id: 'he-rice', name: 'אורז' };
    (searchCurated as jest.Mock).mockImplementation((query: string) =>
      query === 'עוף' ? [chickenFood] : query === 'אורז' ? [riceFood] : [],
    );
    (searchLocalFoods as jest.Mock).mockResolvedValue([]);
    (searchFoods as jest.Mock).mockResolvedValue([]);

    const resolved = await resolveFoodSpeechItems(
      parseFoodSpeechTranscript('מאתיים גרם עוף ו100 גרם של אורז', 'he').items,
      { language: 'he' },
    );

    expect(resolved.map((item) => item.parsed.query)).toEqual(['עוף', 'אורז']);
    expect(searchCurated).toHaveBeenNthCalledWith(1, 'עוף', 'he');
    expect(searchCurated).toHaveBeenNthCalledWith(2, 'אורז', 'he');
    expect(searchFoods).toHaveBeenNthCalledWith(1, 'עוף', 'he');
    expect(searchFoods).toHaveBeenNthCalledWith(2, 'אורז', 'he');
    expect(searchCurated).toHaveBeenCalledTimes(2);
    expect(searchFoods).toHaveBeenCalledTimes(2);
    expect(searchCurated).not.toHaveBeenCalledWith(expect.stringContaining('גרם'), 'he');
    expect(searchFoods).not.toHaveBeenCalledWith(expect.stringContaining('גרם'), 'he');
  });

  it('keeps amount-only Hebrew items unmatched without searching or matching premade dishes', async () => {
    const [resolved] = await resolveFoodSpeechItems(
      parseFoodSpeechTranscript('מאה גרם', 'he').items,
      { language: 'he', premadeDishes: [premadeDish] },
    );

    expect(resolved.parsed.query).toBe('');
    expect(resolved.status).toBe('unmatched');
    expect(resolved.matches).toEqual([]);
    expect(resolved.selectedMatch).toBeNull();
    expect(searchLocalFoods).not.toHaveBeenCalled();
    expect(searchCurated).not.toHaveBeenCalled();
    expect(searchFoods).not.toHaveBeenCalled();
  });

  it('keeps a split amount-only Hebrew item unmatched while resolving the following food', async () => {
    const riceFood = { ...curatedFood, id: 'he-rice', name: 'אורז' };
    (searchCurated as jest.Mock).mockImplementation((query: string) =>
      query === 'אורז' ? [riceFood] : [],
    );
    (searchLocalFoods as jest.Mock).mockResolvedValue([]);
    (searchFoods as jest.Mock).mockResolvedValue([]);

    const resolved = await resolveFoodSpeechItems(
      parseFoodSpeechTranscript('מאה גרם ומאתיים גרם אורז', 'he').items,
      { language: 'he', premadeDishes: [premadeDish] },
    );

    expect(resolved.map((item) => [item.parsed.query, item.status])).toEqual([
      ['', 'unmatched'],
      ['אורז', 'matched'],
    ]);
    expect(searchCurated).toHaveBeenCalledTimes(1);
    expect(searchCurated).toHaveBeenCalledWith('אורז', 'he');
    expect(searchFoods).toHaveBeenCalledTimes(1);
    expect(searchFoods).toHaveBeenCalledWith('אורז', 'he');
  });

  it('uses normalized ASR homophone queries across all speech search sources', async () => {
    const flourFood: OpenFoodFactsFood = {
      ...curatedFood,
      id: 'gofit-flour',
      name: 'Flour',
    };
    (searchCurated as jest.Mock).mockReturnValue([flourFood]);
    (searchLocalFoods as jest.Mock).mockResolvedValue([]);
    (searchFoods as jest.Mock).mockResolvedValue([]);

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '100 g flower',
          query: 'flower',
          quantity: { kind: 'grams', grams: 100 },
          brand: null,
          warnings: [],
        },
      ],
      { language: 'en' },
    );

    expect(searchLocalFoods).toHaveBeenCalledWith('flour', {
      mealType: undefined,
      hourOfDay: undefined,
    });
    expect(searchCurated).toHaveBeenCalledWith('flour', 'en');
    expect(searchFoods).toHaveBeenCalledWith('flour', 'en');
    expect(resolved.selectedMatch).toEqual({
      food: flourFood,
      source: 'curated_food',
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
          quantity: { kind: 'grams', grams: 200 },
          brand: null,
          warnings: [],
        },
      ],
      { language: 'en', mealType: 'lunch', hourOfDay: 12 },
    );

    expect(resolved.status).toBe('matched');
    expect(resolved.matches.map((match) => match.source)).toEqual(['local_food', 'curated_food']);
    expect(resolved.selectedMatch).toEqual({ food: localFood, source: 'local_food' });
  });

  it('keeps local matches ahead of exact Open Food Facts matches in the shared search priority', async () => {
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
          quantity: { kind: 'grams', grams: 200 },
          brand: null,
          warnings: [],
        },
      ],
      { language: 'en', mealType: 'lunch', hourOfDay: 12 },
    );

    expect(resolved.matches[0]).toEqual({ food: localFood, source: 'local_food' });
    expect(resolved.selectedMatch).toEqual({
      food: localFood,
      source: 'local_food',
    });
  });

  it('does not fallback to built-in foods when a brand API lookup fails', async () => {
    (searchFoods as jest.Mock).mockRejectedValue(new Error('network'));

    const [resolved] = await resolveFoodSpeechItems(
      [
        {
          rawText: '150 g yogurt brand activia',
          query: 'yogurt',
          quantity: { kind: 'grams', grams: 150 },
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
          quantity: { kind: 'grams', grams: 100 },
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

  it('ranks an exact saved dish above ordinary food matches', async () => {
    const ordinaryChickenBowl = { ...curatedFood, id: 'food-bowl', name: 'Chicken Bowl' };
    (searchLocalFoods as jest.Mock).mockResolvedValue([ordinaryChickenBowl]);
    (searchCurated as jest.Mock).mockReturnValue([]);
    (searchFoods as jest.Mock).mockResolvedValue([]);

    const [resolved] = await resolveFoodSpeechItems(
      parseFoodSpeechTranscript('chicken bowl', 'en').items,
      { language: 'en', premadeDishes: [premadeDish] },
    );

    expect(resolved.selectedMatch).toEqual({ source: 'premade', dish: premadeDish });
    expect(resolved.matches[1]).toEqual({ source: 'local_food', food: ordinaryChickenBowl });
  });

  it('restricts portion-qualified searches to saved dishes', async () => {
    const [resolved] = await resolveFoodSpeechItems(
      parseFoodSpeechTranscript('2 portions chicken bowl', 'en').items,
      { language: 'en', premadeDishes: [premadeDish] },
    );

    expect(resolved.matches).toEqual([{ source: 'premade', dish: premadeDish }]);
    expect(searchLocalFoods).not.toHaveBeenCalled();
    expect(searchCurated).not.toHaveBeenCalled();
    expect(searchFoods).not.toHaveBeenCalled();
  });
});
