import {
  getByBarcode,
  getProduct,
  normalizeOpenFoodFactsProduct,
  openFoodFactsClient,
  searchFoods,
} from '../openFoodFacts';

describe('openFoodFacts', () => {
  const fetchMock = jest.fn();

  function getFetchUrl(callIndex = 0) {
    return new URL(String(fetchMock.mock.calls[callIndex][0]));
  }

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('normalizes complete nutrition into a selectable item', () => {
    expect(
      normalizeOpenFoodFactsProduct({
        code: '123',
        product_name: 'Greek Yogurt',
        brands: 'GoFit',
        nutriments: {
          'energy-kcal_100g': 97,
          proteins_100g: 9.8,
          fat_100g: 4.2,
          carbohydrates_100g: 3.9,
        },
      }),
    ).toEqual({
      id: '123',
      name: 'Greek Yogurt',
      brand: 'GoFit',
      imageUrl: null,
      nutritionPer100g: {
        calories: 97,
        proteinGrams: 9.8,
        fatGrams: 4.2,
        carbsGrams: 3.9,
      },
      isSelectable: true,
      classification: 'unknown',
    });
  });

  it('normalizes liquid nutrition from 100ml nutriments into a selectable item', () => {
    expect(
      normalizeOpenFoodFactsProduct({
        code: 'drink-1',
        product_name: 'Orange Juice',
        categories_tags: ['en:beverages', 'en:fruit-juices'],
        nutriments: {
          'energy-kcal_100ml': 45,
          proteins_100ml: 0.7,
          fat_100ml: 0.1,
          carbohydrates_100ml: 10.4,
        },
      }),
    ).toEqual({
      id: 'drink-1',
      name: 'Orange Juice',
      brand: null,
      imageUrl: null,
      nutritionPer100g: {
        calories: 45,
        proteinGrams: 0.7,
        fatGrams: 0.1,
        carbsGrams: 10.4,
      },
      servingUnit: 'ml',
      isSelectable: true,
      classification: 'food',
    });
  });

  it('prefers localized product names when the requested language is available', () => {
    expect(
      normalizeOpenFoodFactsProduct(
        {
          code: 'he-1',
          product_name: 'Greek Yogurt',
          product_name_he: 'יוגורט יווני',
          product_name_ru: 'Греческий йогурт',
          brands: 'GoFit',
          nutriments: {
            'energy-kcal_100g': 97,
            proteins_100g: 9.8,
            fat_100g: 4.2,
            carbohydrates_100g: 3.9,
          },
        },
        'he',
      ),
    ).toEqual({
      id: 'he-1',
      name: 'יוגורט יווני',
      brand: 'GoFit',
      imageUrl: null,
      nutritionPer100g: {
        calories: 97,
        proteinGrams: 9.8,
        fatGrams: 4.2,
        carbsGrams: 3.9,
      },
      isSelectable: true,
      classification: 'unknown',
    });
  });

  it('marks products with missing nutrition as non-selectable', () => {
    expect(
      normalizeOpenFoodFactsProduct({
        code: '124',
        product_name: 'Mystery Bar',
        nutriments: {
          'energy-kcal_100g': 210,
          proteins_100g: 7,
        },
      }),
    ).toEqual({
      id: '124',
      name: 'Mystery Bar',
      brand: null,
      imageUrl: null,
      nutritionPer100g: null,
      isSelectable: false,
      classification: 'unknown',
    });
  });

  it('searches foods through Search-a-licious with the required headers', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        hits: [
          {
            code: 'abc',
            product_name: 'Chicken Breast',
            brands: ['Farm'],
            image_front_small_url: 'https://example.com/chicken.jpg',
            nutriments: {
              'energy-kcal_100g': 165,
              proteins_100g: 31,
              fat_100g: 3.6,
              carbohydrates_100g: 0,
            },
          },
        ],
      }),
    });

    await expect(searchFoods('chicken')).resolves.toEqual([
      {
        id: 'abc',
        name: 'Chicken Breast',
        brand: 'Farm',
        imageUrl: 'https://example.com/chicken.jpg',
        nutritionPer100g: {
          calories: 165,
          proteinGrams: 31,
          fatGrams: 3.6,
          carbsGrams: 0,
        },
        isSelectable: true,
        classification: 'unknown',
      },
    ]);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('https://search.openfoodfacts.org/search?'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'Accept-Language': 'en',
          'User-Agent': openFoodFactsClient.userAgent,
        }),
      }),
    );

    const searchUrl = getFetchUrl();
    expect(searchUrl.searchParams.get('langs')).toBe('en');
    expect(searchUrl.searchParams.get('q')).toBe('chicken');
  });

  it('falls back to the legacy world search when Search-a-licious returns 5xx', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          products: [
            {
              code: 'ru-1',
              product_name: 'Творог',
              product_name_ru: 'Творог',
              product_name_en: 'Cottage Cheese',
              brands: 'Farm',
              nutriments: {
                'energy-kcal_100g': 98,
                proteins_100g: 11,
                fat_100g: 4.3,
                carbohydrates_100g: 3.4,
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          products: [],
        }),
      });

    await expect(searchFoods('творог', 'ru')).resolves.toEqual([
      {
        id: 'ru-1',
        name: 'Творог',
        brand: 'Farm',
        imageUrl: null,
        nutritionPer100g: {
          calories: 98,
          proteinGrams: 11,
          fatGrams: 4.3,
          carbsGrams: 3.4,
        },
        isSelectable: true,
        classification: 'unknown',
      },
    ]);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('https://search.openfoodfacts.org/search?'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'Accept-Language': 'ru',
          'User-Agent': openFoodFactsClient.userAgent,
        }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('https://world.openfoodfacts.org/cgi/search.pl?'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'Accept-Language': 'ru',
          'User-Agent': openFoodFactsClient.userAgent,
        }),
      }),
    );

    const legacyUrl = getFetchUrl(1);
    expect(legacyUrl.searchParams.get('tagtype_0')).toBe('categories');
    expect(legacyUrl.searchParams.get('tag_contains_0')).toBe('does_not_contain');
    expect(legacyUrl.searchParams.get('tag_0')).toBe('cosmetics');
    expect(legacyUrl.searchParams.get('tagtype_1')).toBe('categories');
    expect(legacyUrl.searchParams.get('tag_1')).toBe('pet-foods');
    expect(legacyUrl.searchParams.get('tagtype_2')).toBe('categories');
    expect(legacyUrl.searchParams.get('tag_2')).toBe('non-food-products');
  });

  it('falls back to the legacy world search when Search-a-licious returns 4xx', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          products: [
            {
              code: 'fallback-1',
              product_name: 'Chicken Breast',
              brands: 'Farm',
              nutriments: {
                'energy-kcal_100g': 165,
                proteins_100g: 31,
                fat_100g: 3.6,
                carbohydrates_100g: 0,
              },
            },
          ],
        }),
      });

    await expect(searchFoods('chicken')).resolves.toEqual([
      {
        id: 'fallback-1',
        name: 'Chicken Breast',
        brand: 'Farm',
        imageUrl: null,
        nutritionPer100g: {
          calories: 165,
          proteinGrams: 31,
          fatGrams: 3.6,
          carbsGrams: 0,
        },
        isSelectable: true,
        classification: 'unknown',
      },
    ]);

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('https://world.openfoodfacts.org/cgi/search.pl?'),
      expect.anything(),
    );
  });

  it('merges locale mirror results for russian searches', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          hits: [
            {
              code: 'ru-primary',
              product_name: 'Молоко',
              brands: ['Farm'],
              nutriments: {
                'energy-kcal_100g': 60,
                proteins_100g: 3,
                fat_100g: 3.2,
                carbohydrates_100g: 4.8,
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          products: [
            {
              code: 'ru-mirror',
              product_name_ru: 'Молоко фермерское',
              brands: 'Mirror Farm',
              nutriments: {
                'energy-kcal_100g': 63,
                proteins_100g: 3.1,
                fat_100g: 3.4,
                carbohydrates_100g: 4.7,
              },
            },
          ],
        }),
      });

    await expect(searchFoods('молоко', 'ru')).resolves.toEqual([
      {
        id: 'ru-primary',
        name: 'Молоко',
        brand: 'Farm',
        imageUrl: null,
        nutritionPer100g: {
          calories: 60,
          proteinGrams: 3,
          fatGrams: 3.2,
          carbsGrams: 4.8,
        },
        isSelectable: true,
        classification: 'unknown',
      },
      {
        id: 'ru-mirror',
        name: 'Молоко фермерское',
        brand: 'Mirror Farm',
        imageUrl: null,
        nutritionPer100g: {
          calories: 63,
          proteinGrams: 3.1,
          fatGrams: 3.4,
          carbsGrams: 4.7,
        },
        isSelectable: true,
        classification: 'unknown',
      },
    ]);

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('https://ru.openfoodfacts.org/cgi/search.pl?'),
      expect.anything(),
    );
  });

  it('returns only distinct product names while preserving API result order', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hits: [
          {
            code: 'yogurt-first',
            product_name: 'Greek Yogurt',
            brands: 'First Brand',
            nutriments: {
              'energy-kcal_100g': 97,
              proteins_100g: 9.8,
              fat_100g: 4.2,
              carbohydrates_100g: 3.9,
            },
          },
          {
            code: 'yogurt-duplicate',
            product_name: 'greek   yogurt',
            brands: 'Second Brand',
            nutriments: {
              'energy-kcal_100g': 105,
              proteins_100g: 8,
              fat_100g: 5,
              carbohydrates_100g: 4,
            },
          },
          {
            code: 'plain-yogurt',
            product_name: 'Plain Yogurt',
            nutriments: {
              'energy-kcal_100g': 63,
              proteins_100g: 5.3,
              fat_100g: 1.6,
              carbohydrates_100g: 7,
            },
          },
        ],
      }),
    });

    const results = await searchFoods('yogurt');

    expect(results.map(({ id, name }) => ({ id, name }))).toEqual([
      { id: 'yogurt-first', name: 'Greek Yogurt' },
      { id: 'plain-yogurt', name: 'Plain Yogurt' },
    ]);
  });

  it('filters non-food products out of search results', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hits: [
          {
            code: 'cosmetic-1',
            product_name: 'Nivea Cream',
            product_type: 'beauty',
            categories_tags: ['en:cosmetics'],
          },
          {
            code: 'food-1',
            product_name: 'Cottage Cheese',
            brands: 'Farm',
            product_type: 'food',
            nutriments: {
              'energy-kcal_100g': 98,
              proteins_100g: 11,
              fat_100g: 4.3,
              carbohydrates_100g: 3.4,
            },
          },
        ],
      }),
    });

    await expect(searchFoods('nivea')).resolves.toEqual([
      {
        id: 'food-1',
        name: 'Cottage Cheese',
        brand: 'Farm',
        imageUrl: null,
        nutritionPer100g: {
          calories: 98,
          proteinGrams: 11,
          fatGrams: 4.3,
          carbsGrams: 3.4,
        },
        isSelectable: true,
        classification: 'food',
      },
    ]);
  });

  it('filters products without complete nutrition out of search results', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hits: [
          {
            code: 'missing-nutrition-1',
            product_name: 'Mystery Bar',
            product_type: 'food',
            nutriments: {
              'energy-kcal_100g': 210,
              proteins_100g: 7,
            },
          },
          {
            code: 'food-1',
            product_name: 'Cottage Cheese',
            product_type: 'food',
            nutriments: {
              'energy-kcal_100g': 98,
              proteins_100g: 11,
              fat_100g: 4.3,
              carbohydrates_100g: 3.4,
            },
          },
        ],
      }),
    });

    await expect(searchFoods('bar')).resolves.toEqual([
      {
        id: 'food-1',
        name: 'Cottage Cheese',
        brand: null,
        imageUrl: null,
        nutritionPer100g: {
          calories: 98,
          proteinGrams: 11,
          fatGrams: 4.3,
          carbsGrams: 3.4,
        },
        isSelectable: true,
        classification: 'food',
      },
    ]);
  });

  it('keeps cocoa butter products that have both cosmetic and food tags', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hits: [
          {
            code: 'cocoa-1',
            product_name: 'Cocoa Butter',
            categories_tags: ['en:cosmetics', 'en:fats'],
            nutriments: {
              'energy-kcal_100g': 884,
              proteins_100g: 0,
              fat_100g: 100,
              carbohydrates_100g: 0,
            },
          },
        ],
      }),
    });

    await expect(searchFoods('cocoa butter')).resolves.toEqual([
      {
        id: 'cocoa-1',
        name: 'Cocoa Butter',
        brand: null,
        imageUrl: null,
        nutritionPer100g: {
          calories: 884,
          proteinGrams: 0,
          fatGrams: 100,
          carbsGrams: 0,
        },
        isSelectable: true,
        classification: 'food',
      },
    ]);
  });

  it('prefers a food-classified duplicate over a non-food mirror duplicate', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          hits: [
            {
              code: 'shared-1',
              product_name: 'Cocoa Butter',
              product_type: 'food',
              categories_tags: ['en:cosmetics', 'en:fats'],
              nutriments: {
                'energy-kcal_100g': 884,
                proteins_100g: 0,
                fat_100g: 100,
                carbohydrates_100g: 0,
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          products: [
            {
              code: 'shared-1',
              product_name: 'Cosmetic cocoa butter',
              product_type: 'beauty',
              categories_tags: ['en:cosmetics'],
            },
          ],
        }),
      });

    await expect(searchFoods('cocoa butter', 'ru')).resolves.toEqual([
      {
        id: 'shared-1',
        name: 'Cocoa Butter',
        brand: null,
        imageUrl: null,
        nutritionPer100g: {
          calories: 884,
          proteinGrams: 0,
          fatGrams: 100,
          carbsGrams: 0,
        },
        isSelectable: true,
        classification: 'food',
      },
    ]);
  });

  it('returns null when a product lookup has no usable product payload', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        product: {
          code: '404',
        },
      }),
    });

    await expect(getProduct('404')).resolves.toBeNull();
  });

  it('looks up a product by barcode using the api v0 endpoint', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 1,
        product: {
          code: '5901234123457',
          product_name: 'Protein Bar',
          brands: 'GoFit',
          nutriments: {
            'energy-kcal_100g': 380,
            proteins_100g: 24,
            fat_100g: 11,
            carbohydrates_100g: 41,
          },
        },
      }),
    });

    await expect(getByBarcode('5901234123457')).resolves.toEqual({
      id: '5901234123457',
      name: 'Protein Bar',
      brand: 'GoFit',
      imageUrl: null,
      nutritionPer100g: {
        calories: 380,
        proteinGrams: 24,
        fatGrams: 11,
        carbsGrams: 41,
      },
      isSelectable: true,
      classification: 'unknown',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v0/product/5901234123457.json'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'User-Agent': openFoodFactsClient.userAgent,
        }),
      }),
    );
  });

  it('returns null when the barcode endpoint reports no match', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 0,
      }),
    });

    await expect(getByBarcode('0000')).resolves.toBeNull();
  });

  it('uses localized names for barcode lookups when available', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 1,
        product: {
          code: '482000000001',
          product_name: 'Buckwheat',
          product_name_ru: 'Гречка',
          brands: 'GoFit',
          nutriments: {
            'energy-kcal_100g': 343,
            proteins_100g: 13.3,
            fat_100g: 3.4,
            carbohydrates_100g: 71.5,
          },
        },
      }),
    });

    await expect(getByBarcode('482000000001', 'ru')).resolves.toEqual({
      id: '482000000001',
      name: 'Гречка',
      brand: 'GoFit',
      imageUrl: null,
      nutritionPer100g: {
        calories: 343,
        proteinGrams: 13.3,
        fatGrams: 3.4,
        carbsGrams: 71.5,
      },
      isSelectable: true,
      classification: 'unknown',
    });
  });

  it('marks cosmetic barcode lookups as non-food without dropping them', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        status: 1,
        product: {
          code: '4005900999991',
          product_name: 'Shampoo',
          product_type: 'beauty',
          categories_tags: ['en:shampoos'],
        },
      }),
    });

    await expect(getByBarcode('4005900999991')).resolves.toEqual({
      id: '4005900999991',
      name: 'Shampoo',
      brand: null,
      imageUrl: null,
      nutritionPer100g: null,
      isSelectable: false,
      classification: 'non_food',
      nonFoodReason: 'cosmetic',
    });
  });
});
