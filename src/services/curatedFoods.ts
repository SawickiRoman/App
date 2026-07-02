import MiniSearch from 'minisearch';
import type { OpenFoodFactsFood } from './openFoodFacts';

const CURATED_ID_PREFIX = 'gofit-';
const SUPPORTED_CURATED_LANGUAGES = ['en', 'he', 'ru'] as const;

type SupportedCuratedLanguage = (typeof SUPPORTED_CURATED_LANGUAGES)[number];

interface RawCuratedRecord {
  Category: string;
  Product: string;
  'Calories (kcal)': number;
  'Proteins (g)': number;
  'Fats (g)': number;
  'Carbohydrates (g)': number;
  imageUrl?: string | null;
}

interface RawCuratedTranslationRecord {
  Product: string;
  he?: string;
  ru?: string;
  aliases?: Partial<Record<SupportedCuratedLanguage, string[]>>;
}

interface CuratedFoodDocument extends Omit<OpenFoodFactsFood, 'name'> {
  englishName: string;
  translations: Partial<Record<Exclude<SupportedCuratedLanguage, 'en'>, string>>;
  aliases: Partial<Record<SupportedCuratedLanguage, string[]>>;
}

interface IndexedCuratedFoodDocument {
  id: string;
  name: string;
  searchText: string;
}

type CuratedSearchIndexes = Record<
  SupportedCuratedLanguage,
  MiniSearch<IndexedCuratedFoodDocument>
>;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeLanguage(language?: string): SupportedCuratedLanguage {
  const normalized = language?.trim().toLowerCase().split(/[-_]/)[0];

  if (normalized && SUPPORTED_CURATED_LANGUAGES.includes(normalized as SupportedCuratedLanguage)) {
    return normalized as SupportedCuratedLanguage;
  }

  return 'en';
}

function makeId(record: RawCuratedRecord): string {
  return `${CURATED_ID_PREFIX}${slugify(record.Product)}`;
}

function normalizeAliases(
  translation: RawCuratedTranslationRecord | undefined,
): Partial<Record<SupportedCuratedLanguage, string[]>> {
  if (!translation?.aliases) {
    return {};
  }

  const normalizedAliases: Partial<Record<SupportedCuratedLanguage, string[]>> = {};

  for (const language of SUPPORTED_CURATED_LANGUAGES) {
    const values = translation.aliases[language];

    if (!Array.isArray(values)) {
      continue;
    }

    const nextValues = values.map((value) => value.trim()).filter((value) => value.length > 0);

    if (nextValues.length > 0) {
      normalizedAliases[language] = nextValues;
    }
  }

  return normalizedAliases;
}

function toDocument(
  record: RawCuratedRecord,
  translation: RawCuratedTranslationRecord | undefined,
): CuratedFoodDocument {
  const servingUnit = record.Category.trim().toLowerCase() === 'beverages' ? 'ml' : undefined;

  return {
    id: makeId(record),
    englishName: record.Product,
    translations: {
      he: translation?.he?.trim() || undefined,
      ru: translation?.ru?.trim() || undefined,
    },
    aliases: normalizeAliases(translation),
    brand: null,
    imageUrl: record.imageUrl ?? null,
    nutritionPer100g: {
      calories: record['Calories (kcal)'],
      proteinGrams: record['Proteins (g)'],
      fatGrams: record['Fats (g)'],
      carbsGrams: record['Carbohydrates (g)'],
    },
    ...(servingUnit ? { servingUnit } : {}),
    isSelectable: true,
    classification: 'food',
  };
}

function getLocalizedName(
  document: CuratedFoodDocument,
  language: SupportedCuratedLanguage,
): string {
  if (language === 'he') {
    return document.translations.he ?? document.englishName;
  }

  if (language === 'ru') {
    return document.translations.ru ?? document.englishName;
  }

  return document.englishName;
}

function buildSearchText(
  document: CuratedFoodDocument,
  language: SupportedCuratedLanguage,
): string {
  const tokens = new Set<string>([document.englishName, getLocalizedName(document, language)]);

  for (const alias of document.aliases[language] ?? []) {
    tokens.add(alias);
  }

  return [...tokens].join(' ');
}

function createMiniSearch(): MiniSearch<IndexedCuratedFoodDocument> {
  return new MiniSearch<IndexedCuratedFoodDocument>({
    fields: ['name', 'searchText'],
    storeFields: ['id'],
  });
}

function createSearchIndexes(documents: CuratedFoodDocument[]): CuratedSearchIndexes {
  return {
    en: buildSearchIndexForLanguage(documents, 'en'),
    he: buildSearchIndexForLanguage(documents, 'he'),
    ru: buildSearchIndexForLanguage(documents, 'ru'),
  };
}

function buildSearchIndexForLanguage(
  documents: CuratedFoodDocument[],
  language: SupportedCuratedLanguage,
): MiniSearch<IndexedCuratedFoodDocument> {
  const miniSearch = createMiniSearch();

  miniSearch.addAll(
    documents.map((document) => ({
      id: document.id,
      name: getLocalizedName(document, language),
      searchText: buildSearchText(document, language),
    })),
  );

  return miniSearch;
}

function toOpenFoodShape(
  document: CuratedFoodDocument,
  language: SupportedCuratedLanguage,
): OpenFoodFactsFood {
  return {
    id: document.id,
    name: getLocalizedName(document, language),
    brand: document.brand,
    imageUrl: document.imageUrl,
    nutritionPer100g: document.nutritionPer100g,
    isSelectable: document.isSelectable,
    classification: 'food',
  };
}

let searchIndexesByLanguage: CuratedSearchIndexes | null = null;
let documentsById: Map<string, CuratedFoodDocument> | null = null;

function ensureLoaded(): void {
  if (searchIndexesByLanguage && documentsById) {
    return;
  }

  const rawFoods = require('../data/curatedFoods.json') as RawCuratedRecord[];
  const rawTranslations =
    require('../data/curatedFoodTranslations.json') as RawCuratedTranslationRecord[];
  const translationsByProduct = new Map(
    rawTranslations.map((translation) => [translation.Product, translation]),
  );
  const documents = rawFoods.map((record) =>
    toDocument(record, translationsByProduct.get(record.Product)),
  );

  documentsById = new Map(documents.map((document) => [document.id, document]));
  searchIndexesByLanguage = createSearchIndexes(documents);
}

export function searchCurated(query: string, language?: string): OpenFoodFactsFood[] {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [];
  }

  ensureLoaded();

  const preferredLanguage = normalizeLanguage(language);
  const results = searchIndexesByLanguage![preferredLanguage].search(normalizedQuery, {
    prefix: true,
    fuzzy: 0.2,
    boost: { name: 2.5, searchText: 1 },
  });

  return results
    .map((result) => documentsById!.get(String(result.id)))
    .filter((document): document is CuratedFoodDocument => document !== undefined)
    .map((document) => toOpenFoodShape(document, preferredLanguage));
}

export function getCuratedById(id: string, language?: string): OpenFoodFactsFood | null {
  if (!id.startsWith(CURATED_ID_PREFIX)) {
    return null;
  }

  ensureLoaded();

  const document = documentsById!.get(id);

  if (!document) {
    return null;
  }

  return toOpenFoodShape(document, normalizeLanguage(language));
}

export function isCuratedId(id: string): boolean {
  return id.startsWith(CURATED_ID_PREFIX);
}
