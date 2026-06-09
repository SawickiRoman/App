import { parseFoodSpeechTranscript } from '../foodSpeechParser';

describe('foodSpeechParser', () => {
  it('extracts grams and a single food query from an English phrase', () => {
    expect(parseFoodSpeechTranscript('200 grams chicken rice', 'en').items).toEqual([
      expect.objectContaining({
        rawText: '200 grams chicken rice',
        query: 'chicken rice',
        grams: 200,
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
        grams: 100,
        brand: null,
        warnings: [],
      }),
    );
    expect(parseFoodSpeechTranscript('100 grams of chicken', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'chicken',
        grams: 100,
        warnings: [],
      }),
    );
  });

  it('parses localized half-kilo phrases as 500 grams', () => {
    expect(parseFoodSpeechTranscript('half kilo rice', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'rice',
        grams: 500,
      }),
    );
    expect(parseFoodSpeechTranscript('חצי קילו אורז', 'he').items[0]).toEqual(
      expect.objectContaining({
        query: 'אורז',
        grams: 500,
      }),
    );
    expect(parseFoodSpeechTranscript('полкило рис', 'ru').items[0]).toEqual(
      expect.objectContaining({
        query: 'рис',
        grams: 500,
      }),
    );
  });

  it('splits multiple quantified items joined by connector words', () => {
    const result = parseFoodSpeechTranscript('200 g chicken and 100 g bread', 'en');

    expect(result.items).toEqual([
      expect.objectContaining({
        query: 'chicken',
        grams: 200,
      }),
      expect.objectContaining({
        query: 'bread',
        grams: 100,
      }),
    ]);
  });

  it('routes explicit brand phrases by extracting the brand marker', () => {
    expect(parseFoodSpeechTranscript('150 g yogurt brand activia', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'yogurt',
        grams: 150,
        brand: 'activia',
      }),
    );
  });

  it('strips spoken English counts from product queries while keeping the default portion', () => {
    expect(parseFoodSpeechTranscript('One big Mac', 'en').items[0]).toEqual(
      expect.objectContaining({
        rawText: 'One big Mac',
        query: 'big Mac',
        grams: 100,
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
        grams: 100,
        brand: null,
        warnings: ['unsupported_count'],
      }),
    );
  });

  it('defaults unsupported bare counts to 100 grams with a warning', () => {
    expect(parseFoodSpeechTranscript('2 eggs', 'en').items[0]).toEqual(
      expect.objectContaining({
        query: 'eggs',
        grams: 100,
        brand: null,
        warnings: ['unsupported_count'],
      }),
    );
  });

  it('keeps ambiguous unquantified phrases as a single item', () => {
    expect(parseFoodSpeechTranscript('chicken and rice', 'en').items).toEqual([
      expect.objectContaining({
        query: 'chicken and rice',
        grams: 100,
        warnings: ['missing_quantity'],
      }),
    ]);
  });

  it('normalizes common Russian voice food phrases before parsing', () => {
    expect(parseFoodSpeechTranscript('Добавь, пожалуйста, 200 грамм риса', 'ru').items[0]).toEqual(
      expect.objectContaining({
        rawText: 'Добавь, пожалуйста, 200 грамм риса',
        query: 'рис',
        grams: 200,
        warnings: [],
      }),
    );
    expect(parseFoodSpeechTranscript('полкило творога', 'ru').items[0]).toEqual(
      expect.objectContaining({
        query: 'творог',
        grams: 500,
      }),
    );
    expect(parseFoodSpeechTranscript('добавь 150 г курица', 'ru').items[0]).toEqual(
      expect.objectContaining({
        query: 'курица',
        grams: 150,
      }),
    );
  });
});
