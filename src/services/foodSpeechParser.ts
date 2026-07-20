export type FoodSpeechParserWarning = 'missing_quantity' | 'unsupported_count';

export type FoodSpeechQuantity =
  | { kind: 'grams'; grams: number }
  | { kind: 'portions'; portions: number }
  | { kind: 'unspecified' };

export interface ParsedFoodSpeechItem {
  rawText: string;
  query: string;
  quantity: FoodSpeechQuantity;
  brand: string | null;
  warnings: FoodSpeechParserWarning[];
}

export interface FoodSpeechParseResult {
  transcript: string;
  items: ParsedFoodSpeechItem[];
}

type SupportedSpeechLanguage = 'en' | 'he' | 'ru';

const DEFAULT_GRAMS = 100;

const hebrewCountNumberWords: Record<string, number> = {
  אחד: 1,
  אחת: 1,
  שני: 2,
  שתי: 2,
  שניים: 2,
  שתיים: 2,
  שלוש: 3,
  שלושה: 3,
  ארבע: 4,
  ארבעה: 4,
  חמש: 5,
  חמישה: 5,
  שש: 6,
  שישה: 6,
  שבע: 7,
  שבעה: 7,
  שמונה: 8,
  תשע: 9,
  תשעה: 9,
  עשר: 10,
  עשרה: 10,
};

const hebrewTensNumberWords: Record<string, number> = {
  עשרים: 20,
  שלושים: 30,
  ארבעים: 40,
  חמישים: 50,
  שישים: 60,
  שבעים: 70,
  שמונים: 80,
  תשעים: 90,
};

function wordsToPattern(words: string[]): string {
  return words
    .sort((left, right) => right.length - left.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&').replace(/\s+/gu, '\\s+'))
    .join('|');
}

const hebrewCountNumberWordPattern = wordsToPattern(Object.keys(hebrewCountNumberWords));
const hebrewSingleDigitNumberWordPattern = wordsToPattern(
  Object.keys(hebrewCountNumberWords).filter((word) => hebrewCountNumberWords[word] < 10),
);
const hebrewTensNumberWordPattern = wordsToPattern(Object.keys(hebrewTensNumberWords));
const hebrewHundredsNumberWordPattern = `(?:מאה|מאתיים|(?:שלוש|ארבע|חמש|שש|שבע|שמונה|תשע)\\s+מאות)`;
const hebrewSubHundredNumberWordPattern =
  `(?:(?:${hebrewTensNumberWordPattern})(?:\\s+ו?(?:${hebrewSingleDigitNumberWordPattern}))?` +
  `|(?:${hebrewCountNumberWordPattern}))`;
const hebrewGramNumberWordPattern =
  `(?:(?:${hebrewHundredsNumberWordPattern})(?:\\s+ו?(?:${hebrewSubHundredNumberWordPattern}))?` +
  `|(?:${hebrewSubHundredNumberWordPattern}))`;
const gramUnitPattern = 'g|gr|gram|grams|גרם|ג|г|гр|грамм|грамма|граммов';
const kilogramUnitPattern =
  'kg|kgs|kilogram|kilograms|kilo|קילו|ק"ג|кг|кило|килограмм|килограмма|килограммов';
const amountEndPattern = '(?=\\s|[?!,.;:]|$)';
const quantifiedWeightAmountPattern =
  `(?:\\d+(?:[.,]\\d+)?\\s*(?:${gramUnitPattern}|${kilogramUnitPattern})|` +
  'half\\s*(?:kg|kilo|kilogram)s?|' +
  'חצי\\s*(?:קילו|ק"ג)|' +
  '(?:полкило|пол\\s*кило|половина\\s*(?:кг|кило|килограмма))|' +
  `(?:${hebrewGramNumberWordPattern})\\s*(?:${gramUnitPattern}))`;
const vagueEnglishItemStartPattern = String.raw`(?:(?:a\s+)?handful|some|a\s+little|a\s+bit\s+of|(?:a\s+)?pinch|(?:a\s+)?(?:tbsp|tablespoon|teaspoon|tsp))(?:\s+of)?`;
const portionAmountPattern =
  '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|' +
  'один|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|' +
  `${hebrewCountNumberWordPattern})\\s+` +
  '(?:portion|portions|serving|servings|порция|порции|порций|מנה|מנות)';
const itemSplitPattern = new RegExp(
  `(?:[,;]+|\\s+(?:and|וגם|ו|и)\\s+|\\s+ו-?(?=\\d))(?=\\s*(?:${quantifiedWeightAmountPattern}|${portionAmountPattern}|${vagueEnglishItemStartPattern})${amountEndPattern})`,
  'iu',
);
const attachedHebrewWordItemSplitPattern = new RegExp(
  `\\s+ו-?(?=(?:${hebrewGramNumberWordPattern})\\s*(?:${gramUnitPattern})${amountEndPattern})`,
  'giu',
);

const numericUnsupportedCountPattern = /^\s*\d+(?:[.,]\d+)?\s+\S+/u;
const englishUnsupportedCountPattern = /^\s*(?:one)\s+\S+/iu;
const englishQuantityOrUnitOnlyPattern = new RegExp(
  `^\\s*(?:\\d+(?:[.,]\\d+)?\\s*(?:${gramUnitPattern}|${kilogramUnitPattern})?|` +
    `(?:${gramUnitPattern}|${kilogramUnitPattern}))\\s*$`,
  'iu',
);
const hebrewUnsupportedCountPattern = new RegExp(
  `^\\s*(?:${hebrewGramNumberWordPattern})\\s+\\S+`,
  'iu',
);
const englishListIntentPattern =
  /^\s*(?:(?:uh|um|erm|hmm|like)\s+)*(?:(?:can|could)\s+you\s+)?(?:please\s+)?(?:add|ate|buy|get|got|grab|i\s+ate|i\s+had|i\s+need|i\s+want|log|record)\b/iu;

function normalizeLanguage(language?: string): SupportedSpeechLanguage {
  const normalized = language?.trim().toLowerCase().split(/[-_]/)[0];

  return normalized === 'he' || normalized === 'ru' ? normalized : 'en';
}

function normalizeSpaces(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}

function normalizeEnglishFoodQuery(input: string): string {
  return normalizeSpaces(
    input
      .replace(/[?!:]+/gu, ' ')
      .replace(/\b(?:uh|um|erm|hmm)\b[, ]*/giu, ' ')
      .replace(/\b(?:flower)\b/giu, 'flour')
      .replace(/\b(?:serial)\b/giu, 'cereal')
      .replace(/\b(?:stake)\b/giu, 'steak')
      .replace(/\b(?:beats)\b/giu, 'beets')
      .replace(/\b(?:chilly)\b/giu, 'chili'),
  );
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

function normalizeHebrewFoodQuery(input: string): string {
  return normalizeSpaces(input.replace(/^(?:הוסף|להוסיף|אכלתי|רשום)\s*[?!.,;:]+\s*/iu, ''));
}

export function normalizeFoodSpeechText(input: string, language?: string): string {
  const normalizedLanguage = normalizeLanguage(language);
  const normalizedInput = normalizeSpaces(input);

  if (normalizedLanguage === 'ru') {
    return containsCyrillic(normalizedInput)
      ? normalizeRussianFoodQuery(normalizedInput)
      : normalizeEnglishFoodQuery(normalizedInput);
  }

  if (normalizedLanguage === 'he') {
    return normalizeHebrewFoodQuery(normalizedInput);
  }

  return normalizeEnglishFoodQuery(normalizedInput);
}

function stripFillerWords(input: string, language: SupportedSpeechLanguage): string {
  const fillers: Record<SupportedSpeechLanguage, RegExp[]> = {
    en: [
      /(?:^|\s)(?:uh|um|erm|hmm|like)(?=\s|$)/giu,
      /^\s*(?:(?:can|could)\s+you\s+)?(?:please\s+)?(?:add|ate|buy|get|got|grab|i\s+ate|i\s+had|i\s+need|i\s+want|log|record)\s+/iu,
      /(?:^|\s)(?:please|just|actually|maybe)(?=\s|$)/giu,
    ],
    he: [/^(?:הוסף|להוסיף|אכלתי|רשום)\s+/iu],
    ru: [/^(?:добавь|добавить|я съел|я съела|съел|съела|запиши)\s+/iu],
  };

  return normalizeSpaces(
    fillers[language].reduce((next, pattern) => next.replace(pattern, ''), input),
  );
}

function findAttachedHebrewWordItemSplit(
  transcript: string,
  language: SupportedSpeechLanguage,
): RegExpExecArray | null {
  attachedHebrewWordItemSplitPattern.lastIndex = 0;

  for (
    let match = attachedHebrewWordItemSplitPattern.exec(transcript);
    match;
    match = attachedHebrewWordItemSplitPattern.exec(transcript)
  ) {
    const precedingItem = parseItem(transcript.slice(0, match.index), language);
    const isParsedAmount = precedingItem.quantity.kind !== 'unspecified';
    const isFoodQuery =
      Boolean(precedingItem.query) && parseHebrewNumberWords(precedingItem.query) === null;

    if (isParsedAmount || isFoodQuery) {
      return match;
    }
  }

  return null;
}

function splitEnglishUnquantifiedListItemText(itemText: string): string[] {
  if (!englishListIntentPattern.test(itemText)) {
    return [itemText];
  }

  const textWithoutIntent = stripFillerWords(itemText, 'en');

  if (
    !textWithoutIntent.includes(' and ') ||
    parseAmount(textWithoutIntent, 'en').quantity.kind !== 'unspecified'
  ) {
    return [itemText];
  }

  const finalConnectorIndex = textWithoutIntent.toLocaleLowerCase().lastIndexOf(' and ');
  const beforeConnector = textWithoutIntent.slice(0, finalConnectorIndex);
  const afterConnector = textWithoutIntent.slice(finalConnectorIndex + ' and '.length);

  if (/\band\b/iu.test(beforeConnector)) {
    return [itemText];
  }

  const chunks = [...beforeConnector.split(/\s+/u), afterConnector]
    .map((chunk) => normalizeSpaces(chunk))
    .filter(Boolean);

  return chunks.length >= 3 && chunks.every((chunk) => !hasUnsupportedCount(chunk, 'en'))
    ? chunks
    : [itemText];
}

function hasRecognizedEnglishQuantity(itemText: string): boolean {
  const parsedQuantity = parsePortions(itemText, 'en') ?? parseAmount(itemText, 'en');

  return parsedQuantity.quantity.kind !== 'unspecified';
}

function isEnglishCompositionSide(itemText: string): boolean {
  const normalizedItemText = normalizeSpaces(itemText);

  return (
    Boolean(normalizedItemText) &&
    !englishQuantityOrUnitOnlyPattern.test(normalizedItemText) &&
    !hasRecognizedEnglishQuantity(normalizedItemText)
  );
}

function splitEnglishWithCompositionItemText(itemText: string): string[] {
  if (hasRecognizedEnglishQuantity(itemText)) {
    return [itemText];
  }

  const normalizedItemText = normalizeSpaces(itemText);
  const connectorPattern = /\s+with(?:\s*[?!.,;:]+\s*|\s+)/giu;
  const connectorMatch = connectorPattern.exec(normalizedItemText);
  const hasMultipleConnectors = Boolean(
    connectorMatch && connectorPattern.exec(normalizedItemText),
  );

  if (
    !connectorMatch ||
    connectorMatch.index === 0 ||
    hasMultipleConnectors ||
    /\band\b/iu.test(normalizedItemText)
  ) {
    return [itemText];
  }

  const beforeConnector = normalizedItemText.slice(0, connectorMatch.index);
  const afterConnector = normalizedItemText.slice(connectorMatch.index + connectorMatch[0].length);

  return isEnglishCompositionSide(beforeConnector) && isEnglishCompositionSide(afterConnector)
    ? [beforeConnector, afterConnector]
    : [itemText];
}

function splitTranscriptIntoItemTexts(
  transcript: string,
  language: SupportedSpeechLanguage,
): string[] {
  const items: string[] = [];
  let remaining = transcript;

  while (remaining.trim()) {
    const standardMatch = itemSplitPattern.exec(remaining);
    const attachedHebrewWordMatch =
      language === 'he' ? findAttachedHebrewWordItemSplit(remaining, language) : null;
    const match =
      standardMatch &&
      (!attachedHebrewWordMatch || standardMatch.index <= attachedHebrewWordMatch.index)
        ? standardMatch
        : attachedHebrewWordMatch;

    if (!match?.index) {
      items.push(remaining.trim());
      break;
    }

    items.push(remaining.slice(0, match.index).trim());
    remaining = remaining.slice(match.index + match[0].length);
  }

  return items
    .filter((item) => item.length > 0)
    .flatMap((item) => (language === 'en' ? splitEnglishUnquantifiedListItemText(item) : [item]))
    .flatMap((item) => (language === 'en' ? splitEnglishWithCompositionItemText(item) : [item]));
}

function stripHebrewConjunction(word: string): string {
  return word.startsWith('ו') ? word.slice(1) : word;
}

function parseHebrewNumberWords(input: string): number | null {
  const words = normalizeSpaces(input).split(' ');
  let total = 0;
  let index = 0;

  if (words[index] === 'מאה') {
    total = 100;
    index += 1;
  } else if (words[index] === 'מאתיים') {
    total = 200;
    index += 1;
  } else if (
    hebrewCountNumberWords[words[index]] >= 3 &&
    hebrewCountNumberWords[words[index]] <= 9 &&
    words[index + 1] === 'מאות'
  ) {
    total = hebrewCountNumberWords[words[index]] * 100;
    index += 2;
  }

  if (index < words.length) {
    const nextWord = stripHebrewConjunction(words[index]);
    const tens = hebrewTensNumberWords[nextWord];

    if (tens) {
      total += tens;
      index += 1;

      if (index < words.length) {
        const units = hebrewCountNumberWords[stripHebrewConjunction(words[index])];

        if (!units || units >= 10) {
          return null;
        }

        total += units;
        index += 1;
      }
    } else {
      const count = hebrewCountNumberWords[nextWord];

      if (!count) {
        return null;
      }

      total += count;
      index += 1;
    }
  }

  return total > 0 && index === words.length ? total : null;
}

function estimateSomeGrams(query: string): number {
  if (/\b(?:butter|oil|mayo|mayonnaise|sauce|honey|jam|peanut\s+butter)\b/iu.test(query)) {
    return 14;
  }

  if (/\b(?:nuts?|almonds?|cashews?|walnuts?|peanuts?)\b/iu.test(query)) {
    return 30;
  }

  return DEFAULT_GRAMS;
}

function parseAmount(
  itemText: string,
  language: SupportedSpeechLanguage,
): { quantity: FoodSpeechQuantity; textWithoutAmount: string } {
  const halfKiloPattern =
    /(?:^|\s)(half\s*(?:kg|kilo|kilogram)s?|חצי\s*(?:קילו|ק"ג)|(?:полкило|пол\s*кило|половина\s*(?:кг|кило|килограмма)))(?=\s|[?!,.;:]|$)/iu;
  const halfMatch = halfKiloPattern.exec(itemText);

  if (halfMatch) {
    return {
      quantity: { kind: 'grams', grams: 500 },
      textWithoutAmount: normalizeSpaces(itemText.replace(halfKiloPattern, '')),
    };
  }

  const kgPattern =
    /(\d+(?:[.,]\d+)?)\s*(?:kg|kgs|kilogram|kilograms|kilo|קילו|ק"ג|кг|кило|килограмм|килограмма|килограммов)(?=\s|[?!,.;:]|$)/iu;
  const kgMatch = kgPattern.exec(itemText);

  if (kgMatch) {
    const kilograms = Number(kgMatch[1].replace(',', '.'));

    return {
      quantity: { kind: 'grams', grams: Math.max(1, Math.round(kilograms * 1000)) },
      textWithoutAmount: normalizeSpaces(itemText.replace(kgPattern, '')),
    };
  }

  const gramsPattern =
    /(\d+(?:[.,]\d+)?)\s*(?:g|gr|gram|grams|גרם|ג|г|гр|грамм|грамма|граммов)(?=\s|[?!,.;:]|$)/iu;
  const gramsMatch = gramsPattern.exec(itemText);

  if (gramsMatch) {
    const grams = Number(gramsMatch[1].replace(',', '.'));

    return {
      quantity: { kind: 'grams', grams: Math.max(1, Math.round(grams)) },
      textWithoutAmount: normalizeSpaces(itemText.replace(gramsPattern, '')),
    };
  }

  if (language === 'he') {
    const hebrewGramsPattern = new RegExp(
      `(?:^|\\s)(${hebrewGramNumberWordPattern})\\s*(?:${gramUnitPattern})${amountEndPattern}`,
      'iu',
    );
    const hebrewGramsMatch = hebrewGramsPattern.exec(itemText);

    if (hebrewGramsMatch) {
      const grams = parseHebrewNumberWords(hebrewGramsMatch[1]);

      if (grams) {
        return {
          quantity: { kind: 'grams', grams },
          textWithoutAmount: normalizeSpaces(itemText.replace(hebrewGramsPattern, '')),
        };
      }
    }
  }

  if (language === 'en') {
    const vaguePatterns: { pattern: RegExp; grams: number | ((query: string) => number) }[] = [
      { pattern: /^\s*(?:a\s+)?handful(?:\s+of)?\s+(.+)$/iu, grams: 30 },
      { pattern: /^\s*(?:some|a\s+little|a\s+bit\s+of)\s+(.+)$/iu, grams: estimateSomeGrams },
      { pattern: /^\s*(?:a\s+)?pinch(?:\s+of)?\s+(.+)$/iu, grams: 1 },
      { pattern: /^\s*(?:a\s+)?(?:tbsp|tablespoon)(?:\s+of)?\s+(.+)$/iu, grams: 15 },
      { pattern: /^\s*(?:a\s+)?(?:tsp|teaspoon)(?:\s+of)?\s+(.+)$/iu, grams: 5 },
    ];

    for (const { pattern, grams } of vaguePatterns) {
      const match = pattern.exec(itemText);

      if (match?.[1]) {
        const query = normalizeSpaces(match[1]);

        return {
          quantity: {
            kind: 'grams',
            grams: typeof grams === 'function' ? grams(query) : grams,
          },
          textWithoutAmount: query,
        };
      }
    }
  }

  return {
    quantity: { kind: 'unspecified' },
    textWithoutAmount: normalizeSpaces(itemText),
  };
}

const portionNumberWords: Record<SupportedSpeechLanguage, Record<string, number>> = {
  en: {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  },
  ru: {
    один: 1,
    одна: 1,
    два: 2,
    две: 2,
    три: 3,
    четыре: 4,
    пять: 5,
    шесть: 6,
    семь: 7,
    восемь: 8,
    девять: 9,
    десять: 10,
  },
  he: {
    ...hebrewCountNumberWords,
  },
};

const portionPatterns: Record<SupportedSpeechLanguage, RegExp> = {
  en: /^\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:portion|portions|serving|servings)\s+/iu,
  ru: /^\s*(\d+|один|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять)\s+(?:порция|порции|порций)\s+/iu,
  he: /^\s*(\d+|אחד|אחת|שני|שתי|שניים|שתיים|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר|עשרה)\s+(?:מנה|מנות)\s+/iu,
};

function parsePortions(
  itemText: string,
  language: SupportedSpeechLanguage,
): { quantity: FoodSpeechQuantity; textWithoutAmount: string } | null {
  const match = portionPatterns[language].exec(itemText);

  if (!match) {
    return null;
  }

  const token = match[1].toLocaleLowerCase(language);
  const portions = /^\d+$/u.test(token) ? Number(token) : portionNumberWords[language][token];

  if (!portions || portions < 1) {
    return null;
  }

  return {
    quantity: { kind: 'portions', portions },
    textWithoutAmount: normalizeSpaces(itemText.slice(match[0].length)),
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
      query: stripTrailingQueryPunctuation(itemText),
      brand: null,
    };
  }

  return {
    query: stripTrailingQueryPunctuation(itemText.slice(0, match.index)),
    brand: stripTrailingQueryPunctuation(match[1]).toLowerCase(),
  };
}

function stripTrailingQueryPunctuation(input: string): string {
  return normalizeSpaces(input.replace(/[?!.,;:]+$/gu, ''));
}

function stripLeadingUnsupportedCount(input: string): string {
  return normalizeSpaces(input.replace(/^\s*\d+(?:[.,]\d+)?\s+/u, ''));
}

function hasUnsupportedCount(input: string, language: SupportedSpeechLanguage): boolean {
  return (
    numericUnsupportedCountPattern.test(input) ||
    englishUnsupportedCountPattern.test(input) ||
    (language === 'he' && hebrewUnsupportedCountPattern.test(input))
  );
}

function stripUnsupportedCount(input: string, language: SupportedSpeechLanguage): string {
  if (englishUnsupportedCountPattern.test(input)) {
    return normalizeSpaces(input.replace(/^\s*one\s+/iu, ''));
  }

  if (language === 'he' && hebrewUnsupportedCountPattern.test(input)) {
    return normalizeSpaces(
      input.replace(new RegExp(`^\\s*(?:${hebrewGramNumberWordPattern})\\s+`, 'iu'), ''),
    );
  }

  return stripLeadingUnsupportedCount(input);
}

function stripLeadingQueryConnectors(input: string, language: SupportedSpeechLanguage): string {
  const connectorPatterns: Record<SupportedSpeechLanguage, RegExp[]> = {
    en: [/^[?!.,;:]+\s*/u, /^(?:of)\s+/iu],
    he: [/^[?!.,;:]+\s*/u, /^(?:של)\s+/iu],
    ru: [/^[?!.,;:]+\s*/u],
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
  const amount =
    parsePortions(textWithoutFillers, language) ?? parseAmount(textWithoutFillers, language);
  const warnings: FoodSpeechParserWarning[] = [];
  let candidate = amount.textWithoutAmount;
  let shouldStripLeadingConnectors = amount.quantity.kind !== 'unspecified';

  if (amount.quantity.kind === 'unspecified') {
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
    quantity: amount.quantity,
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
    items: splitTranscriptIntoItemTexts(normalizedTranscript, preferredLanguage).map(
      (itemText, index, items) => {
        const rawItems = splitTranscriptIntoItemTexts(rawTranscript, preferredLanguage);
        const rawText = rawItems.length === items.length ? rawItems[index] : rawTranscript;

        return parseItem(rawText, preferredLanguage, itemText);
      },
    ),
  };
}

export const foodSpeechParser = {
  parseFoodSpeechTranscript,
};
