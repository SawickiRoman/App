import type { MealType, UserMealEntry } from '../types/firestore';
import { searchFoods, type OpenFoodFactsFood } from './openFoodFacts';
import { normalizeFoodSpeechText, type ParsedFoodSpeechItem } from './foodSpeechParser';
import type { PremadeDishRecord } from './premadeDishes';
import { searchFood } from './foodSearch';

export type SpeechFoodMatchSource = Extract<
  UserMealEntry['source'],
  'open_food_facts' | 'curated_food' | 'local_food'
>;

export interface SpeechOrdinaryFoodMatch {
  food: OpenFoodFactsFood;
  source: SpeechFoodMatchSource;
}

export interface SpeechPremadeDishMatch {
  dish: PremadeDishRecord;
  source: 'premade';
}

export type SpeechFoodMatch = SpeechOrdinaryFoodMatch | SpeechPremadeDishMatch;

export interface ResolvedSpeechFoodItem {
  parsed: ParsedFoodSpeechItem;
  status: 'matched' | 'unmatched';
  matches: SpeechFoodMatch[];
  selectedMatch: SpeechFoodMatch | null;
}

interface ResolveFoodSpeechOptions {
  language?: string;
  mealType?: MealType;
  hourOfDay?: number;
  premadeDishes?: PremadeDishRecord[];
}

const FOOD_SEARCH_TIMEOUT_MS = 4000;

function normalizeLanguageTag(language?: string): string {
  return language?.trim().toLowerCase().split(/[-_]/)[0] || 'en';
}

function isLatinQuery(query: string): boolean {
  return /\p{Script=Latin}/u.test(query) && !/\p{Script=Hebrew}|\p{Script=Cyrillic}/u.test(query);
}

function getOpenFoodFactsSearchLanguages(query: string, language?: string): string[] {
  const preferredLanguage = normalizeLanguageTag(language);

  if (preferredLanguage !== 'en' && isLatinQuery(query)) {
    return [preferredLanguage, 'en'];
  }

  return [preferredLanguage];
}

async function resolveBrandedItem(
  parsed: ParsedFoodSpeechItem,
  language?: string,
): Promise<SpeechFoodMatch[]> {
  if (!parsed.brand) {
    return [];
  }

  const query = normalizeFoodSpeechText(`${parsed.query} ${parsed.brand}`.trim(), language);
  const foods = (
    await Promise.all(
      getOpenFoodFactsSearchLanguages(query, language).map((searchLanguage) =>
        withTimeout(searchFoods(query, searchLanguage), FOOD_SEARCH_TIMEOUT_MS, []).catch(() => []),
      ),
    )
  ).flat();

  return foods.map((food) => ({
    food,
    source: 'open_food_facts',
  }));
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timeoutId = setTimeout(() => resolve(fallback), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

async function resolveBuiltInItem(
  parsed: ParsedFoodSpeechItem,
  options: ResolveFoodSpeechOptions,
): Promise<SpeechFoodMatch[]> {
  const query = normalizeFoodSpeechText(parsed.query, options.language);
  const { results } = await searchFood(query, {
    language: options.language,
    mealType: options.mealType,
    hourOfDay: options.hourOfDay,
  });

  return results.map(({ food, source }) => ({ food, source }));
}

function resolvePremadeDishMatches(
  parsed: ParsedFoodSpeechItem,
  dishes: PremadeDishRecord[],
  language?: string,
): { exact: SpeechPremadeDishMatch[]; partial: SpeechPremadeDishMatch[] } {
  const query = normalizeFoodSpeechText(parsed.query, language).toLocaleLowerCase();
  const exact: SpeechPremadeDishMatch[] = [];
  const partial: SpeechPremadeDishMatch[] = [];

  for (const dish of dishes) {
    const name = normalizeFoodSpeechText(dish.name, language).toLocaleLowerCase();
    const match = { source: 'premade' as const, dish };

    if (name === query) {
      exact.push(match);
    } else if (name.startsWith(query) || name.includes(query) || query.includes(name)) {
      partial.push(match);
    }
  }

  return { exact, partial };
}

async function resolveOneFoodSpeechItem(
  parsed: ParsedFoodSpeechItem,
  options: ResolveFoodSpeechOptions,
): Promise<ResolvedSpeechFoodItem> {
  if (!parsed.query.trim()) {
    return {
      parsed,
      status: 'unmatched',
      matches: [],
      selectedMatch: null,
    };
  }

  let matches: SpeechFoodMatch[] = [];

  try {
    if (parsed.brand) {
      matches = await resolveBrandedItem(parsed, options.language);
    } else {
      const premadeMatches = resolvePremadeDishMatches(
        parsed,
        options.premadeDishes ?? [],
        options.language,
      );

      matches =
        parsed.quantity.kind === 'portions'
          ? [...premadeMatches.exact, ...premadeMatches.partial]
          : [
              ...premadeMatches.exact,
              ...(await resolveBuiltInItem(parsed, options)),
              ...premadeMatches.partial,
            ];
    }
  } catch {
    matches = [];
  }

  const selectableMatches = matches.filter(
    (match) =>
      match.source === 'premade' ||
      (match.food.classification !== 'non_food' &&
        match.food.isSelectable &&
        match.food.nutritionPer100g !== null),
  );

  return {
    parsed,
    status: selectableMatches.length > 0 ? 'matched' : 'unmatched',
    matches: selectableMatches,
    selectedMatch: selectableMatches[0] ?? null,
  };
}

export async function resolveFoodSpeechItems(
  items: ParsedFoodSpeechItem[],
  options: ResolveFoodSpeechOptions = {},
): Promise<ResolvedSpeechFoodItem[]> {
  return Promise.all(items.map((item) => resolveOneFoodSpeechItem(item, options)));
}

export const foodSpeechSearch = {
  resolveFoodSpeechItems,
};
