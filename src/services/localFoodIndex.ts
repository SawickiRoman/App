import AsyncStorage from '@react-native-async-storage/async-storage';
import MiniSearch from 'minisearch';
import type { MealType } from '../types/firestore';
import type { OpenFoodFactsFood } from './openFoodFacts';

const LOCAL_FOOD_INDEX_STORAGE_KEY = 'gofit:local-food-index:v1';
const MAX_HOUR_HISTORY = 12;

interface IndexedFoodDocument extends OpenFoodFactsFood {
  brand: string;
  mealTypeCounts: Record<MealType, number>;
  hourHistory: number[];
}

interface PersistedLocalFoodIndex {
  documents: IndexedFoodDocument[];
  serializedIndex: string;
}

interface LocalFoodSearchContext {
  mealType?: MealType;
  hourOfDay?: number;
}

type RankedIndexedFoodResult = IndexedFoodDocument & {
  brand: string | null;
  score: number;
};

let miniSearch = createMiniSearch();
let documentsById = new Map<string, IndexedFoodDocument>();
let isLoaded = false;
let loadPromise: Promise<void> | null = null;

function createMiniSearch() {
  return new MiniSearch<IndexedFoodDocument>({
    fields: ['name', 'brand'],
    storeFields: [
      'id',
      'name',
      'brand',
      'imageUrl',
      'nutritionPer100g',
      'servingUnit',
      'isSelectable',
      'classification',
      'nonFoodReason',
      'mealTypeCounts',
      'hourHistory',
    ],
  });
}

function createEmptyMealTypeCounts(): Record<MealType, number> {
  return {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    snack: 0,
  };
}

function normalizeHourOfDay(hourOfDay: number): number {
  const normalized = Math.round(hourOfDay) % 24;
  return normalized < 0 ? normalized + 24 : normalized;
}

function hoursAreNearby(left: number, right: number): boolean {
  const distance = Math.abs(left - right);
  return Math.min(distance, 24 - distance) <= 2;
}

function buildIndexedFoodDocument(
  food: OpenFoodFactsFood,
  mealType: MealType,
  hourOfDay: number,
  existing?: IndexedFoodDocument,
): IndexedFoodDocument {
  const normalizedHour = normalizeHourOfDay(hourOfDay);
  const mealTypeCounts = existing ? { ...existing.mealTypeCounts } : createEmptyMealTypeCounts();
  mealTypeCounts[mealType] += 1;

  const nextHourHistory = existing
    ? [normalizedHour, ...existing.hourHistory.filter((hour) => hour !== normalizedHour)]
    : [normalizedHour];

  return {
    ...food,
    brand: food.brand ?? '',
    mealTypeCounts,
    hourHistory: nextHourHistory.slice(0, MAX_HOUR_HISTORY),
  };
}

function normalizeIndexedFoodDocument(document: IndexedFoodDocument): IndexedFoodDocument {
  return {
    ...document,
    classification: document.classification ?? 'food',
  };
}

async function ensureLoaded(): Promise<void> {
  if (isLoaded) {
    return;
  }

  if (!loadPromise) {
    loadPromise = (async () => {
      const raw = await AsyncStorage.getItem(LOCAL_FOOD_INDEX_STORAGE_KEY);

      if (!raw) {
        isLoaded = true;
        return;
      }

      try {
        const parsed = JSON.parse(raw) as PersistedLocalFoodIndex;
        const documents = (parsed.documents ?? []).map((document) =>
          normalizeIndexedFoodDocument(document),
        );

        documentsById = new Map(documents.map((document) => [document.id, document]));

        if (parsed.serializedIndex) {
          miniSearch = MiniSearch.loadJSON<IndexedFoodDocument>(parsed.serializedIndex, {
            fields: ['name', 'brand'],
            storeFields: [
              'id',
              'name',
              'brand',
              'imageUrl',
              'nutritionPer100g',
              'servingUnit',
              'isSelectable',
              'classification',
              'nonFoodReason',
              'mealTypeCounts',
              'hourHistory',
            ],
          });
        } else {
          miniSearch = createMiniSearch();
          miniSearch.addAll(documents);
        }
      } catch {
        miniSearch = createMiniSearch();
        documentsById = new Map();
      }

      isLoaded = true;
    })().finally(() => {
      loadPromise = null;
    });
  }

  await loadPromise;
}

async function persistIndex(): Promise<void> {
  await AsyncStorage.setItem(
    LOCAL_FOOD_INDEX_STORAGE_KEY,
    JSON.stringify({
      documents: [...documentsById.values()],
      serializedIndex: JSON.stringify(miniSearch.toJSON()),
    } satisfies PersistedLocalFoodIndex),
  );
}

export async function search(
  query: string,
  context?: LocalFoodSearchContext,
): Promise<OpenFoodFactsFood[]> {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [];
  }

  await ensureLoaded();

  const normalizedContextHour =
    typeof context?.hourOfDay === 'number' ? normalizeHourOfDay(context.hourOfDay) : null;

  const results = miniSearch.search(normalizedQuery, {
    prefix: true,
    fuzzy: 0.2,
    boost: { name: 2, brand: 1.2 },
  });

  return results
    .map((result) => {
      const document = documentsById.get(String(result.id));

      if (!document) {
        return null;
      }

      let contextBonus = 0;

      if (context?.mealType && document.mealTypeCounts[context.mealType] > 0) {
        contextBonus += 0.3;
      }

      if (
        normalizedContextHour !== null &&
        document.hourHistory.some((hour) => hoursAreNearby(hour, normalizedContextHour))
      ) {
        contextBonus += 0.2;
      }

      return {
        ...document,
        brand: document.brand || null,
        score: result.score + contextBonus,
      };
    })
    .filter((result): result is RankedIndexedFoodResult => result !== null)
    .sort((left, right) => right.score - left.score)
    .map(({ score: _score, ...food }) => ({
      ...food,
      brand: food.brand || null,
    }));
}

export async function remember(
  food: OpenFoodFactsFood,
  mealType: MealType,
  hourOfDay: number,
): Promise<void> {
  if (!food.id || !food.name.trim()) {
    return;
  }

  await ensureLoaded();

  const nextDocument = buildIndexedFoodDocument(
    food,
    mealType,
    hourOfDay,
    documentsById.get(food.id),
  );
  const alreadyIndexed = documentsById.has(nextDocument.id);

  documentsById.set(nextDocument.id, nextDocument);

  if (alreadyIndexed) {
    miniSearch.replace(nextDocument);
  } else {
    miniSearch.add(nextDocument);
  }

  await persistIndex();
}

export const localFoodIndex = {
  search,
  remember,
};
