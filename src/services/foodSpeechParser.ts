export type FoodSpeechParserWarning = 'missing_quantity' | 'unsupported_count';

export interface ParsedFoodSpeechItem {
  rawText: string;
  query: string;
  grams: number;
  brand: string | null;
  warnings: FoodSpeechParserWarning[];
}

export interface FoodSpeechParseResult {
  transcript: string;
  items: ParsedFoodSpeechItem[];
}

type SupportedSpeechLanguage = 'en' | 'he' | 'ru';

const DEFAULT_GRAMS = 100;

const itemSplitPattern =
  /(?:[,;]+|\s+(?:and|וגם|ו|и)\s+)(?=\s*(?:\d+(?:[.,]\d+)?|half|חצי|полкило|пол\s*кило|половина)\s*(?:g|gr|gram|grams|kg|kgs|kilogram|kilograms|kilo|גרם|ג|קילו|ק"ג|кг|г|гр|грамм|грамма|граммов|кило|килограмм|килограмма|килограммов)(?=\s|$))/iu;

const numericUnsupportedCountPattern = /^\s*\d+(?:[.,]\d+)?\s+\S+/u;
const englishUnsupportedCountPattern = /^\s*(?:one)\s+\S+/iu;

function normalizeLanguage(language?: string): SupportedSpeechLanguage {
  const normalized = language?.trim().toLowerCase().split(/[-_]/)[0];

  return normalized === 'he' || normalized === 'ru' ? normalized : 'en';
}

function normalizeSpaces(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}

function containsCyrillic(input: string): boolean {
  return /\p{Script=Cyrillic}/u.test(input);
}

function normalizeRussianFoodQuery(input: string): string {
  return normalizeSpaces(
    input
      .toLocaleLowerCase('ru')
      .replace(/[?!.,;:]+/gu, ' ')
      .replace(/(^|\s)пожалуйста(?=\s|$)/giu, ' ')
      .replace(/(^|\s)риса(?=\s|$)/giu, ' рис')
      .replace(/(^|\s)творога(?=\s|$)/giu, ' творог')
      .replace(/(^|\s)курицы(?=\s|$)/giu, ' курица')
      .replace(/(^|\s)курин(?:ой|ую|ая|ое)\s+грудк(?:и|а|у)(?=\s|$)/giu, ' куриная грудка'),
  );
}

export function normalizeFoodSpeechText(input: string, language?: string): string {
  const normalizedLanguage = normalizeLanguage(language);
  const normalizedInput = normalizeSpaces(input);

  if (normalizedLanguage === 'ru') {
    return containsCyrillic(normalizedInput)
      ? normalizeRussianFoodQuery(normalizedInput)
      : normalizedInput;
  }

  return normalizedInput;
}

function stripFillerWords(input: string, language: SupportedSpeechLanguage): string {
  const fillers: Record<SupportedSpeechLanguage, RegExp[]> = {
    en: [/^(?:add|ate|i ate|i had|log|record)\s+/iu, /\s+(?:please)$/iu],
    he: [/^(?:הוסף|להוסיף|אכלתי|רשום)\s+/iu],
    ru: [/^(?:добавь|добавить|я съел|я съела|съел|съела|запиши)\s+/iu],
  };

  return normalizeSpaces(
    fillers[language].reduce((next, pattern) => next.replace(pattern, ''), input),
  );
}

function splitTranscriptIntoItemTexts(transcript: string): string[] {
  const items: string[] = [];
  let remaining = transcript;

  while (remaining.trim()) {
    const match = itemSplitPattern.exec(remaining);

    if (!match?.index) {
      items.push(remaining.trim());
      break;
    }

    items.push(remaining.slice(0, match.index).trim());
    remaining = remaining.slice(match.index + match[0].length);
  }

  return items.filter((item) => item.length > 0);
}

function parseAmount(itemText: string): { grams: number; textWithoutAmount: string; found: boolean } {
  const halfKiloPattern =
    /(?:^|\s)(half\s*(?:kg|kilo|kilogram)s?|חצי\s*(?:קילו|ק"ג)|(?:полкило|пол\s*кило|половина\s*(?:кг|кило|килограмма)))(?=\s|$)/iu;
  const halfMatch = halfKiloPattern.exec(itemText);

  if (halfMatch) {
    return {
      grams: 500,
      textWithoutAmount: normalizeSpaces(itemText.replace(halfKiloPattern, '')),
      found: true,
    };
  }

  const kgPattern =
    /(\d+(?:[.,]\d+)?)\s*(?:kg|kgs|kilogram|kilograms|kilo|קילו|ק"ג|кг|кило|килограмм|килограмма|килограммов)(?=\s|$)/iu;
  const kgMatch = kgPattern.exec(itemText);

  if (kgMatch) {
    const kilograms = Number(kgMatch[1].replace(',', '.'));

    return {
      grams: Math.max(1, Math.round(kilograms * 1000)),
      textWithoutAmount: normalizeSpaces(itemText.replace(kgPattern, '')),
      found: true,
    };
  }

  const gramsPattern =
    /(\d+(?:[.,]\d+)?)\s*(?:g|gr|gram|grams|גרם|ג|г|гр|грамм|грамма|граммов)(?=\s|$)/iu;
  const gramsMatch = gramsPattern.exec(itemText);

  if (gramsMatch) {
    const grams = Number(gramsMatch[1].replace(',', '.'));

    return {
      grams: Math.max(1, Math.round(grams)),
      textWithoutAmount: normalizeSpaces(itemText.replace(gramsPattern, '')),
      found: true,
    };
  }

  return {
    grams: DEFAULT_GRAMS,
    textWithoutAmount: normalizeSpaces(itemText),
    found: false,
  };
}

function extractBrand(
  itemText: string,
  language: SupportedSpeechLanguage,
): { query: string; brand: string | null } {
  const markerPatterns: Record<SupportedSpeechLanguage, RegExp> = {
    en: /\s+(?:brand|from|by|company)\s+(.+)$/iu,
    he: /\s+(?:מותג|של|מבית|חברה)\s+(.+)$/iu,
    ru: /\s+(?:бренд|марка|от|компания)\s+(.+)$/iu,
  };
  const match = markerPatterns[language].exec(itemText);

  if (!match?.index) {
    return {
      query: normalizeSpaces(itemText),
      brand: null,
    };
  }

  return {
    query: normalizeSpaces(itemText.slice(0, match.index)),
    brand: normalizeSpaces(match[1]).toLowerCase(),
  };
}

function stripLeadingUnsupportedCount(input: string): string {
  return normalizeSpaces(input.replace(/^\s*\d+(?:[.,]\d+)?\s+/u, ''));
}

function hasUnsupportedCount(input: string, language: SupportedSpeechLanguage): boolean {
  return (
    numericUnsupportedCountPattern.test(input) ||
    englishUnsupportedCountPattern.test(input)
  );
}

function stripUnsupportedCount(input: string, language: SupportedSpeechLanguage): string {
  if (englishUnsupportedCountPattern.test(input)) {
    return normalizeSpaces(input.replace(/^\s*one\s+/iu, ''));
  }

  return stripLeadingUnsupportedCount(input);
}

function stripLeadingQueryConnectors(
  input: string,
  language: SupportedSpeechLanguage,
): string {
  const connectorPatterns: Record<SupportedSpeechLanguage, RegExp[]> = {
    en: [/^(?:of)\s+/iu],
    he: [],
    ru: [],
  };

  return normalizeSpaces(
    connectorPatterns[language].reduce((next, pattern) => next.replace(pattern, ''), input),
  );
}

function parseItem(
  rawText: string,
  language: SupportedSpeechLanguage,
  parseText = rawText,
): ParsedFoodSpeechItem {
  const textWithoutFillers = stripFillerWords(parseText, language);
  const amount = parseAmount(textWithoutFillers);
  const warnings: FoodSpeechParserWarning[] = [];
  let candidate = amount.textWithoutAmount;
  let shouldStripLeadingConnectors = amount.found;

  if (!amount.found) {
    if (hasUnsupportedCount(candidate, language)) {
      warnings.push('unsupported_count');
      candidate = stripUnsupportedCount(candidate, language);
      shouldStripLeadingConnectors = true;
    } else {
      warnings.push('missing_quantity');
    }
  }

  if (shouldStripLeadingConnectors) {
    candidate = stripLeadingQueryConnectors(candidate, language);
  }

  const { query, brand } = extractBrand(candidate, language);

  return {
    rawText: normalizeSpaces(rawText),
    query,
    grams: amount.grams,
    brand,
    warnings,
  };
}

export function parseFoodSpeechTranscript(
  transcript: string,
  language?: string,
): FoodSpeechParseResult {
  const preferredLanguage = normalizeLanguage(language);
  const rawTranscript = normalizeSpaces(transcript);
  const normalizedTranscript = normalizeFoodSpeechText(transcript, preferredLanguage);

  if (!rawTranscript || !normalizedTranscript) {
    return {
      transcript: '',
      items: [],
    };
  }

  return {
    transcript: rawTranscript,
    items: splitTranscriptIntoItemTexts(normalizedTranscript).map((itemText, index, items) => {
      const rawItems = splitTranscriptIntoItemTexts(rawTranscript);
      const rawText = rawItems.length === items.length ? rawItems[index] : rawTranscript;

      return parseItem(rawText, preferredLanguage, itemText);
    }),
  };
}

export const foodSpeechParser = {
  parseFoodSpeechTranscript,
};
