import type { MealType, UserMealEntry } from '../types/firestore';
import { searchCurated } from './curatedFoods';
import { search as searchLocalFoods } from './localFoodIndex';
import { searchFoods, type OpenFoodFactsFood } from './openFoodFacts';
import { normalizeFoodSpeechText, type ParsedFoodSpeechItem } from './foodSpeechParser';
import type { PremadeDishRecord } from './premadeDishes';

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

interface RankedSpeechFoodMatch extends SpeechOrdinaryFoodMatch {
  score: number;
}

const OPEN_FOOD_FACTS_TIMEOUT_MS = 4000;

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

function dedupeMatches(matches: SpeechOrdinaryFoodMatch[]): SpeechOrdinaryFoodMatch[] {
  const deduped = new Map<string, SpeechOrdinaryFoodMatch>();

  for (const match of matches) {
    if (!deduped.has(match.food.id)) {
      deduped.set(match.food.id, match);
    }
  }

  return [...deduped.values()];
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
        searchFoods(query, searchLanguage),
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
  const openFoodFactsSearch = Promise.all(
    getOpenFoodFactsSearchLanguages(query, options.language).map((searchLanguage) =>
      searchFoods(query, searchLanguage).catch(() => []),
    ),
  ).then((results) => results.flat());
  const [localHits, curatedHits, openFoodFactsHits] = await Promise.all([
    searchLocalFoods(query, {
      mealType: options.mealType,
      hourOfDay: options.hourOfDay,
    }).catch(() => []),
    Promise.resolve(searchCurated(query, options.language)),
    withTimeout(openFoodFactsSearch, OPEN_FOOD_FACTS_TIMEOUT_MS, []),
  ]);

  return rankMatches(
    [
      ...localHits.map((food) => ({
        food,
        source: 'local_food' as const,
      })),
      ...curatedHits.map((food) => ({
        food,
        source: 'curated_food' as const,
      })),
      ...openFoodFactsHits.map((food) => ({
        food,
        source: 'open_food_facts' as const,
      })),
    ],
    query,
  );
}

function getSearchTokens(input: string): Set<string> {
  return new Set(
    normalizeFoodSpeechText(input)
      .toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((token) => token.length > 1),
  );
}

function rankMatches(matches: SpeechOrdinaryFoodMatch[], query: string): SpeechOrdinaryFoodMatch[] {
  const normalizedQuery = normalizeFoodSpeechText(query).toLocaleLowerCase();
  const queryTokens = getSearchTokens(query);

  return dedupeMatches(matches)
    .filter((match) => match.food.classification !== 'non_food' && match.food.nutritionPer100g)
    .map((match): RankedSpeechFoodMatch => {
      const name = normalizeFoodSpeechText(match.food.name).toLocaleLowerCase();
      const brand = normalizeFoodSpeechText(match.food.brand ?? '').toLocaleLowerCase();
      const matchTokens = getSearchTokens(`${match.food.name} ${match.food.brand ?? ''}`);
      const tokenHits = [...queryTokens].filter((token) => matchTokens.has(token)).length;
      const exactName = name === normalizedQuery;
      const exactBrand = Boolean(
        brand && (brand === normalizedQuery || name.includes(normalizedQuery)),
      );
      let score = match.source === 'local_food' ? 500 : match.source === 'curated_food' ? 300 : 100;

      if (exactName) {
        score += match.source === 'open_food_facts' && brand ? 500 : 120;
      }

      if (exactBrand) {
        score += 180;
      }

      if (name.startsWith(normalizedQuery)) {
        score += 40;
      }

      score += tokenHits * 20;

      return { ...match, score };
    })
    .sort((left, right) => right.score - left.score)
    .map(({ score: _score, ...match }) => match);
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
    (match) => match.source === 'premade' || match.food.nutritionPer100g,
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
