import type { MealType, UserMealEntry } from '../types/firestore';
import { searchCurated } from './curatedFoods';
import { search as searchLocalFoods } from './localFoodIndex';
import {
  OpenFoodFactsError,
  searchFoods as searchOpenFoodFactsFoods,
  type OpenFoodFactsFood,
} from './openFoodFacts';

export type FoodSearchSource = Extract<
  UserMealEntry['source'],
  'open_food_facts' | 'curated_food' | 'local_food'
>;

export type FoodSearchErrorType = 'network' | 'generic' | 'no_results';

export interface FoodSearchResult {
  /**
   * The stable food/product identifier used by navigation and persistence.
   * It deliberately mirrors `food.id`, rather than a transient search-row key.
   */
  id: string;
  food: OpenFoodFactsFood;
  source: FoodSearchSource;
}

export interface FoodSearchSourceStatus {
  status: 'success' | 'failed';
  resultCount: number;
  error: FoodSearchErrorType | null;
}

export type FoodSearchSourceStatuses = Record<FoodSearchSource, FoodSearchSourceStatus>;

export interface FoodSearchResponse {
  results: FoodSearchResult[];
  /**
   * A UI-independent, localizable error type. It is set only when no result
   * is available and at least one source failed. A successful search with no
   * usable result reports `no_results`; partial failures remain in
   * `sourceStatuses` while useful fallback results are shown.
   */
  error: FoodSearchErrorType | null;
  sourceStatuses: FoodSearchSourceStatuses;
}

export interface FoodSearchOptions {
  language?: string;
  mealType?: MealType;
  hourOfDay?: number;
}

interface SuccessfulSourceSearch {
  source: FoodSearchSource;
  foods: OpenFoodFactsFood[];
  status: FoodSearchSourceStatus;
}

interface FailedSourceSearch {
  source: FoodSearchSource;
  foods: [];
  status: FoodSearchSourceStatus;
}

type SourceSearch = SuccessfulSourceSearch | FailedSourceSearch;

interface RankedFoodSearchResult extends FoodSearchResult {
  score: number;
  sourceIndex: number;
}

const SOURCE_PRIORITY: Record<FoodSearchSource, number> = {
  local_food: 300,
  curated_food: 200,
  open_food_facts: 100,
};
const OPEN_FOOD_FACTS_TIMEOUT_MS = 4000;

function normalizeLanguageTag(language?: string): string {
  return language?.trim().toLowerCase().split(/[-_]/)[0] || 'en';
}

function isLatinOnlyQuery(query: string): boolean {
  return /\p{Script=Latin}/u.test(query) && !/\p{Script=Hebrew}|\p{Script=Cyrillic}/u.test(query);
}

function getOpenFoodFactsSearchLanguages(query: string, language?: string): string[] {
  const preferredLanguage = normalizeLanguageTag(language);

  if (preferredLanguage !== 'en' && isLatinOnlyQuery(query)) {
    return [preferredLanguage, 'en'];
  }

  return [preferredLanguage];
}

async function withOpenFoodFactsTimeout<T>(operation: Promise<T>): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  try {
    return await new Promise<T>((resolve, reject) => {
      timeoutId = setTimeout(() => {
        reject(new OpenFoodFactsError('network', 'Open Food Facts search timed out'));
      }, OPEN_FOOD_FACTS_TIMEOUT_MS);
      operation.then(resolve, reject);
    });
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

async function searchOpenFoodFactsForQuery(
  query: string,
  language?: string,
): Promise<OpenFoodFactsFood[]> {
  const searches = await Promise.all(
    getOpenFoodFactsSearchLanguages(query, language).map(async (searchLanguage) => {
      try {
        return {
          foods: await withOpenFoodFactsTimeout(searchOpenFoodFactsFoods(query, searchLanguage)),
        };
      } catch (error) {
        return { error };
      }
    }),
  );
  const successfulSearches = searches.filter(
    (search): search is { foods: OpenFoodFactsFood[] } => 'foods' in search,
  );

  if (successfulSearches.length === 0) {
    const failedSearch = searches.find((search): search is { error: unknown } => 'error' in search);

    throw failedSearch?.error ?? new Error('Open Food Facts search failed');
  }

  return successfulSearches.flatMap((search) => search.foods);
}

function toErrorType(error: unknown): FoodSearchErrorType {
  if (
    error instanceof OpenFoodFactsError &&
    (error.kind === 'network' || error.kind === 'server')
  ) {
    return 'network';
  }

  return 'generic';
}

async function runSourceSearch(
  source: FoodSearchSource,
  search: () => Promise<OpenFoodFactsFood[]> | OpenFoodFactsFood[],
): Promise<SourceSearch> {
  try {
    const foods = await search();

    return {
      source,
      foods,
      status: {
        status: 'success',
        resultCount: foods.length,
        error: null,
      },
    };
  } catch (error) {
    return {
      source,
      foods: [],
      status: {
        status: 'failed',
        resultCount: 0,
        error: toErrorType(error),
      },
    };
  }
}

function normalizeForSearch(input: string): string {
  return input.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function getSearchTokens(input: string): Set<string> {
  return new Set(
    normalizeForSearch(input)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((token) => token.length > 1),
  );
}

function isUsableFood(food: OpenFoodFactsFood): boolean {
  return food.classification !== 'non_food' && food.isSelectable && food.nutritionPer100g !== null;
}

function getFoodDeduplicationKeys(food: OpenFoodFactsFood): string[] {
  const normalizedName = normalizeForSearch(food.name);
  const normalizedBrand = normalizeForSearch(food.brand ?? '');

  return [
    `id:${food.id}`,
    // A branded item should not be conflated with a generic food of the same name.
    `name:${normalizedName}|brand:${normalizedBrand}`,
  ];
}

function scoreResult(result: FoodSearchResult, query: string): number {
  const normalizedQuery = normalizeForSearch(query);
  const normalizedName = normalizeForSearch(result.food.name);
  const normalizedBrand = normalizeForSearch(result.food.brand ?? '');
  const queryTokens = getSearchTokens(query);
  const foodTokens = getSearchTokens(`${result.food.name} ${result.food.brand ?? ''}`);
  const matchingTokens = [...queryTokens].filter((token) => foodTokens.has(token)).length;

  let score = matchingTokens * 20;

  if (normalizedName === normalizedQuery) {
    score += 120;
  } else if (normalizedName.startsWith(normalizedQuery)) {
    score += 50;
  } else if (normalizedName.includes(normalizedQuery)) {
    score += 20;
  }

  if (normalizedBrand && normalizedBrand === normalizedQuery) {
    score += 80;
  }

  return score;
}

function rankAndDedupe(searches: SourceSearch[], query: string): FoodSearchResult[] {
  const candidates: RankedFoodSearchResult[] = [];

  for (const search of searches) {
    search.foods.forEach((food, sourceIndex) => {
      if (!isUsableFood(food) || !food.id.trim() || !food.name.trim()) {
        return;
      }

      const result: FoodSearchResult = { id: food.id, food, source: search.source };
      candidates.push({
        ...result,
        score: scoreResult(result, query),
        sourceIndex,
      });
    });
  }

  candidates.sort(
    (left, right) =>
      SOURCE_PRIORITY[right.source] - SOURCE_PRIORITY[left.source] ||
      right.score - left.score ||
      left.sourceIndex - right.sourceIndex ||
      left.id.localeCompare(right.id),
  );

  const seenKeys = new Set<string>();

  return candidates
    .filter((candidate) => {
      const keys = getFoodDeduplicationKeys(candidate.food);

      if (keys.some((key) => seenKeys.has(key))) {
        return false;
      }

      keys.forEach((key) => seenKeys.add(key));
      return true;
    })
    .map(({ score: _score, sourceIndex: _sourceIndex, ...result }) => result);
}

function getResponseError(
  results: FoodSearchResult[],
  sourceStatuses: FoodSearchSourceStatuses,
): FoodSearchErrorType | null {
  if (results.length > 0) {
    return null;
  }

  const remoteStatus = sourceStatuses.open_food_facts;

  if (remoteStatus.status === 'failed') {
    return remoteStatus.error;
  }

  const failedSource = Object.values(sourceStatuses).find((status) => status.status === 'failed');

  return failedSource?.error ?? 'no_results';
}

export async function searchFood(
  query: string,
  options: FoodSearchOptions = {},
): Promise<FoodSearchResponse> {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    const emptyStatus: FoodSearchSourceStatus = {
      status: 'success',
      resultCount: 0,
      error: null,
    };

    return {
      results: [],
      error: null,
      sourceStatuses: {
        local_food: { ...emptyStatus },
        curated_food: { ...emptyStatus },
        open_food_facts: { ...emptyStatus },
      },
    };
  }

  const searches = await Promise.all([
    runSourceSearch('local_food', () =>
      searchLocalFoods(normalizedQuery, {
        mealType: options.mealType,
        hourOfDay: options.hourOfDay,
      }),
    ),
    runSourceSearch('curated_food', () => searchCurated(normalizedQuery, options.language)),
    runSourceSearch('open_food_facts', () =>
      searchOpenFoodFactsForQuery(normalizedQuery, options.language),
    ),
  ]);
  const sourceStatuses = searches.reduce<FoodSearchSourceStatuses>(
    (statuses, search) => ({ ...statuses, [search.source]: search.status }),
    {
      local_food: { status: 'success', resultCount: 0, error: null },
      curated_food: { status: 'success', resultCount: 0, error: null },
      open_food_facts: { status: 'success', resultCount: 0, error: null },
    },
  );
  const results = rankAndDedupe(searches, normalizedQuery);

  return {
    results,
    error: getResponseError(results, sourceStatuses),
    sourceStatuses,
  };
}

export const foodSearch = {
  search: searchFood,
};
