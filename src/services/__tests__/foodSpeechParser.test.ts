import { parseFoodSpeechTranscript } from '../foodSpeechParser';

describe('foodSpeechParser', () => {
  it('extracts grams and a single food query from an English phrase', () => {
    expect(parseFoodSpeechTranscript('200 grams chicken rice', 'en').items).toEqual([
      expect.objectContaining({
        rawText: '200 grams chicken rice',
        query: 'chicken rice',
        quantity: { kind: 'grams', grams: 200 },
        brand: null,
        warnings: [],
      }),
    ]);
  });

  it('strips leading amount connector words from English food queries', () => {
    expect(parseFoodSpeechTranscript('100g of Chicken', 'en').items[0]).toEqual(
      expect.objectContaining({
        rawText: '100g of Chicken',
        query: 'Chicken',
        quantity: { kind: 'grams', grams: 100 },
        brand: null,
        warnings: [],
      }),
    );
    expect(parseFoodSpeechTranscript('100 grams of chicken', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'chicken',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    );
  });

  it('filters common speech disfluencies and command words before extracting food', () => {
    expect(
      parseFoodSpeechTranscript('Um can you please add 100 grams of chicken actually', 'en')
        .items[0],
    ).toEqual(
      expect.objectContaining({
        query: 'chicken',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    );
  });

  it('normalizes common food homophones from ASR transcripts', () => {
    expect(parseFoodSpeechTranscript('100 g flower', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'flour',
        quantity: { kind: 'grams', grams: 100 },
      }),
    );
    expect(parseFoodSpeechTranscript('50 g serial', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'cereal',
        quantity: { kind: 'grams', grams: 50 },
      }),
    );
  });

  it('parses localized half-kilo phrases as 500 grams', () => {
    expect(parseFoodSpeechTranscript('half kilo rice', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'rice',
        quantity: { kind: 'grams', grams: 500 },
      }),
    );
    expect(parseFoodSpeechTranscript('חצי קילו אורז', 'he').items[0]).toEqual(
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 500 },
      }),
    );
    expect(parseFoodSpeechTranscript('полкило рис', 'ru').items[0]).toEqual(
      expect.objectContaining({
        query: 'рис',
        quantity: { kind: 'grams', grams: 500 },
      }),
    );
  });

  it('splits multiple quantified items joined by connector words', () => {
    const result = parseFoodSpeechTranscript('200 g chicken and 100 g bread', 'en');

    expect(result.items).toEqual([
      expect.objectContaining({
        query: 'chicken',
        quantity: { kind: 'grams', grams: 200 },
      }),
      expect.objectContaining({
        query: 'bread',
        quantity: { kind: 'grams', grams: 100 },
      }),
    ]);
  });

  it('splits attached Hebrew conjunctions before quantified items', () => {
    expect(parseFoodSpeechTranscript('200 גרם עוף ו100 גרם אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'עוף',
        quantity: { kind: 'grams', grams: 200 },
        warnings: [],
      }),
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    ]);
    expect(parseFoodSpeechTranscript('200 גרם עוף ו-100 גרם אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'עוף',
        quantity: { kind: 'grams', grams: 200 },
      }),
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
      }),
    ]);
    expect(parseFoodSpeechTranscript('מאתיים גרם עוף ומאה גרם אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'עוף',
        quantity: { kind: 'grams', grams: 200 },
        warnings: [],
      }),
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    ]);
  });

  it('splits an unquantified Hebrew item when an attached quantified next item is unambiguous', () => {
    expect(parseFoodSpeechTranscript('עוף ומאה גרם אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'עוף',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    ]);
  });

  it('splits an amount-only Hebrew item before an attached quantified next item', () => {
    expect(parseFoodSpeechTranscript('מאה גרם ומאתיים גרם אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: '',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 200 },
        warnings: [],
      }),
    ]);
  });

  it('removes Hebrew amount connectors and leading punctuated filler commands', () => {
    expect(parseFoodSpeechTranscript('100 גרם של אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    ]);
    expect(parseFoodSpeechTranscript('הוסף, 100 גרם אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    ]);
  });

  it('handles automatic punctuation around Hebrew commands and amounts', () => {
    expect(parseFoodSpeechTranscript('מאתיים גרם, אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 200 },
        warnings: [],
      }),
    ]);
    expect(parseFoodSpeechTranscript('הוסף. 100 גרם אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
        warnings: [],
      }),
    ]);
  });

  it('still uses commas to split separately quantified Hebrew items', () => {
    expect(parseFoodSpeechTranscript('100 גרם עוף, מאתיים גרם, אורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'עוף',
        quantity: { kind: 'grams', grams: 100 },
      }),
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 200 },
      }),
    ]);
  });

  it('parses common Hebrew number-word gram amounts without polluting queries', () => {
    const cases: [string, number, string][] = [
      ['מאה גרם אורז', 100, 'אורז'],
      ['מאתיים גרם עוף', 200, 'עוף'],
      ['שלוש מאות גרם אורז', 300, 'אורז'],
      ['ארבע מאות גרם עוף', 400, 'עוף'],
      ['חמש מאות גרם אורז', 500, 'אורז'],
      ['שש מאות גרם עוף', 600, 'עוף'],
      ['שבע מאות גרם אורז', 700, 'אורז'],
      ['שמונה מאות גרם עוף', 800, 'עוף'],
      ['תשע מאות גרם עוף', 900, 'עוף'],
      ['אחד גרם מלח', 1, 'מלח'],
      ['אחת גרם מלח', 1, 'מלח'],
      ['שניים גרם מלח', 2, 'מלח'],
      ['שתיים גרם מלח', 2, 'מלח'],
      ['שלוש גרם מלח', 3, 'מלח'],
      ['ארבע גרם מלח', 4, 'מלח'],
      ['חמש גרם מלח', 5, 'מלח'],
      ['שש גרם מלח', 6, 'מלח'],
      ['שבע גרם מלח', 7, 'מלח'],
      ['שמונה גרם מלח', 8, 'מלח'],
      ['תשע גרם מלח', 9, 'מלח'],
      ['עשר גרם אורז', 10, 'אורז'],
      ['עשרה גרם אורז', 10, 'אורז'],
      ['שלושה גרם מלח', 3, 'מלח'],
      ['ארבעה גרם מלח', 4, 'מלח'],
      ['חמישה גרם מלח', 5, 'מלח'],
      ['שישה גרם מלח', 6, 'מלח'],
      ['שבעה גרם מלח', 7, 'מלח'],
      ['תשעה גרם מלח', 9, 'מלח'],
      ['עשרים גרם אורז', 20, 'אורז'],
      ['שלושים גרם אורז', 30, 'אורז'],
      ['ארבעים גרם אורז', 40, 'אורז'],
      ['חמישים גרם אורז', 50, 'אורז'],
      ['שישים גרם אורז', 60, 'אורז'],
      ['שבעים גרם אורז', 70, 'אורז'],
      ['שמונים גרם אורז', 80, 'אורז'],
      ['תשעים גרם אורז', 90, 'אורז'],
      ['מאה חמישים גרם אורז', 150, 'אורז'],
      ['מאה עשרים וחמישה גרם אורז', 125, 'אורז'],
      ['מאתיים ועשרים גרם אורז', 220, 'אורז'],
      ['שלוש מאות עשרים וחמש גרם אורז', 325, 'אורז'],
    ];

    for (const [transcript, grams, query] of cases) {
      expect(parseFoodSpeechTranscript(transcript, 'he').items[0]).toEqual(
        expect.objectContaining({
          query,
          quantity: { kind: 'grams', grams },
          warnings: [],
        }),
      );
    }
  });

  it('strips harmless trailing punctuation from queries and extracted brands', () => {
    expect(parseFoodSpeechTranscript('100 גרם אורז.', 'he').items[0]).toEqual(
      expect.objectContaining({
        query: 'אורז',
        quantity: { kind: 'grams', grams: 100 },
        brand: null,
      }),
    );
    expect(parseFoodSpeechTranscript('100 גרם יוגורט מותג תנובה.', 'he').items[0]).toEqual(
      expect.objectContaining({
        query: 'יוגורט',
        quantity: { kind: 'grams', grams: 100 },
        brand: 'תנובה',
      }),
    );
  });

  it('keeps amount-only Hebrew transcripts as an empty cleaned query', () => {
    expect(parseFoodSpeechTranscript('מאה גרם', 'he').items).toEqual([
      expect.objectContaining({
        query: '',
        quantity: { kind: 'grams', grams: 100 },
        brand: null,
        warnings: [],
      }),
    ]);
  });

  it('strips unsupported Hebrew spoken counts while preserving unspecified quantity behavior', () => {
    expect(parseFoodSpeechTranscript('אחד תפוח', 'he').items[0]).toEqual(
      expect.objectContaining({
        rawText: 'אחד תפוח',
        query: 'תפוח',
        quantity: { kind: 'unspecified' },
        brand: null,
        warnings: ['unsupported_count'],
      }),
    );
  });

  it('keeps ambiguous Hebrew conjunction phrases as one item', () => {
    expect(parseFoodSpeechTranscript('עוף ואורז', 'he').items).toEqual([
      expect.objectContaining({
        query: 'עוף ואורז',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
    ]);
  });

  it('splits clear unquantified spoken product lists while keeping default portions', () => {
    expect(parseFoodSpeechTranscript('buy apples bananas and milk', 'en').items).toEqual([
      expect.objectContaining({
        query: 'apples',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
      expect.objectContaining({
        query: 'bananas',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
      expect.objectContaining({
        query: 'milk',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
    ]);
  });

  it('maps common vague measures to reviewable gram estimates', () => {
    expect(parseFoodSpeechTranscript('a handful of nuts and some butter', 'en').items).toEqual([
      expect.objectContaining({
        query: 'nuts',
        quantity: { kind: 'grams', grams: 30 },
        warnings: [],
      }),
      expect.objectContaining({
        query: 'butter',
        quantity: { kind: 'grams', grams: 14 },
        warnings: [],
      }),
    ]);
  });

  it('routes explicit brand phrases by extracting the brand marker', () => {
    expect(parseFoodSpeechTranscript('150 g yogurt brand activia', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'yogurt',
        quantity: { kind: 'grams', grams: 150 },
        brand: 'activia',
      }),
    );
  });

  it('strips spoken English counts from product queries while keeping the default portion', () => {
    expect(parseFoodSpeechTranscript('One big Mac', 'en').items[0]).toEqual(
      expect.objectContaining({
        rawText: 'One big Mac',
        query: 'big Mac',
        quantity: { kind: 'unspecified' },
        brand: null,
        warnings: ['unsupported_count'],
      }),
    );
  });

  it('strips spoken English counts from Latin product queries in localized app languages', () => {
    expect(parseFoodSpeechTranscript('One Big Mac', 'ru').items[0]).toEqual(
      expect.objectContaining({
        rawText: 'One Big Mac',
        query: 'Big Mac',
        quantity: { kind: 'unspecified' },
        brand: null,
        warnings: ['unsupported_count'],
      }),
    );
  });

  it('defaults unsupported bare counts to 100 grams with a warning', () => {
    expect(parseFoodSpeechTranscript('2 eggs', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'eggs',
        quantity: { kind: 'unspecified' },
        brand: null,
        warnings: ['unsupported_count'],
      }),
    );
  });

  it('keeps ambiguous unquantified phrases as a single item', () => {
    expect(parseFoodSpeechTranscript('chicken and rice', 'en').items).toEqual([
      expect.objectContaining({
        query: 'chicken and rice',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
    ]);
  });

  it('splits the narrow pork-belly-with-noodles composition into independently reviewable items', () => {
    expect(parseFoodSpeechTranscript('pork belly with noodles', 'en').items).toEqual([
      expect.objectContaining({
        rawText: 'pork belly',
        query: 'pork belly',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
      expect.objectContaining({
        rawText: 'noodles',
        query: 'noodles',
        quantity: { kind: 'unspecified' },
        warnings: ['missing_quantity'],
      }),
    ]);
  });

  it('normalizes common Russian voice food phrases before parsing', () => {
    expect(parseFoodSpeechTranscript('Добавь, пожалуйста, 200 грамм риса', 'ru').items[0]).toEqual(
      expect.objectContaining({
        rawText: 'Добавь, пожалуйста, 200 грамм риса',
        query: 'рис',
        quantity: { kind: 'grams', grams: 200 },
        warnings: [],
      }),
    );
    expect(parseFoodSpeechTranscript('полкило творога', 'ru').items[0]).toEqual(
      expect.objectContaining({
        query: 'творог',
        quantity: { kind: 'grams', grams: 500 },
      }),
    );
    expect(parseFoodSpeechTranscript('добавь 150 г курица', 'ru').items[0]).toEqual(
      expect.objectContaining({
        query: 'курица',
        quantity: { kind: 'grams', grams: 150 },
      }),
    );
  });

  it('parses localized portion counts and removes them from dish queries', () => {
    expect(parseFoodSpeechTranscript('two portions chicken bowl', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'chicken bowl',
        quantity: { kind: 'portions', portions: 2 },
        warnings: [],
      }),
    );
    expect(parseFoodSpeechTranscript('три порции борщ', 'ru').items[0]).toEqual(
      expect.objectContaining({
        query: 'борщ',
        quantity: { kind: 'portions', portions: 3 },
        warnings: [],
      }),
    );
    expect(parseFoodSpeechTranscript('שתי מנות קערת עוף', 'he').items[0]).toEqual(
      expect.objectContaining({
        query: 'קערת עוף',
        quantity: { kind: 'portions', portions: 2 },
        warnings: [],
      }),
    );
  });

  it('splits multiple portion-qualified and gram-qualified items', () => {
    expect(parseFoodSpeechTranscript('2 portions chicken bowl and 100 g rice', 'en').items).toEqual(
      [
        expect.objectContaining({
          query: 'chicken bowl',
          quantity: { kind: 'portions', portions: 2 },
        }),
        expect.objectContaining({
          query: 'rice',
          quantity: { kind: 'grams', grams: 100 },
        }),
      ],
    );
  });
});
