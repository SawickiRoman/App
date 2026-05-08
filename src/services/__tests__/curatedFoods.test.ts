import { getCuratedById, isCuratedId, searchCurated } from '../curatedFoods';

describe('curatedFoods', () => {
  it('returns matches for a query that hits a product name', () => {
    const results = searchCurated('potato', 'en');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].name.toLowerCase()).toContain('potato');
    expect(results[0].id).toBe('gofit-potato');
  });

  it('returns matches via fuzzy / prefix search for similar queries', () => {
    expect(searchCurated('oat', 'en').length).toBeGreaterThan(0);
  });

  it('does not match a query against category names (prevents flooding)', () => {
    // "oats" should not return every Fats/Sauces item just because "fats" is 1 edit away
    const results = searchCurated('oats', 'en');
    const fromFatsCategory = results.filter(
      (f) => f.name.toLowerCase().includes('salt') || f.name.toLowerCase().includes('oil'),
    );
    expect(fromFatsCategory.length).toBe(0);
  });

  it('returns an empty list for empty input', () => {
    expect(searchCurated('   ', 'en')).toEqual([]);
  });

  it('returns an empty list for queries that match nothing', () => {
    expect(searchCurated('xyzzynonexistentfood', 'en')).toEqual([]);
  });

  it('produces OpenFoodFactsFood-shaped records with nutrition per 100g', () => {
    const [first] = searchCurated('potato', 'en');
    expect(first.nutritionPer100g).not.toBeNull();
    expect(first.nutritionPer100g).toMatchObject({
      calories: expect.any(Number),
      proteinGrams: expect.any(Number),
      fatGrams: expect.any(Number),
      carbsGrams: expect.any(Number),
    });
    expect(first.isSelectable).toBe(true);
    expect(first.brand).toBeNull();
  });

  it('returns localized names for supported app languages', () => {
    const [hebrew] = searchCurated('אדמה', 'he');
    const [russian] = searchCurated('карто', 'ru');

    expect(hebrew).toMatchObject({
      id: 'gofit-potato',
      name: 'תפוח אדמה',
    });
    expect(russian).toMatchObject({
      id: 'gofit-potato',
      name: 'Картофель',
    });
  });

  it('falls back to english search tokens when a locale is active', () => {
    const [first] = searchCurated('potato', 'he');

    expect(first).toMatchObject({
      id: 'gofit-potato',
      name: 'תפוח אדמה',
    });
  });

  it('looks up a curated entry by id in the requested language', () => {
    const byId = getCuratedById('gofit-potato', 'ru');

    expect(byId).not.toBeNull();
    expect(byId).toMatchObject({
      id: 'gofit-potato',
      name: 'Картофель',
    });
  });

  it('returns null for non-curated ids without touching the index', () => {
    expect(getCuratedById('0123456789012', 'en')).toBeNull();
    expect(isCuratedId('0123456789012')).toBe(false);
    expect(isCuratedId('gofit-potato')).toBe(true);
  });
});
