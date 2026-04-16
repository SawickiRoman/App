import {
  getByBarcode,
  getProduct,
  normalizeOpenFoodFactsProduct,
  openFoodFactsClient,
  searchFoods,
} from '../openFoodFacts';

describe('openFoodFacts', () => {
  const fetchMock = jest.fn();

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
    });
  });

  it('searches foods with the required user agent header', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        products: [
          {
            code: 'abc',
            product_name: 'Chicken Breast',
            brands: 'Farm',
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
      },
    ]);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/cgi/search.pl?'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'User-Agent': openFoodFactsClient.userAgent,
        }),
      }),
    );
  });

  it('tries a locale-aware search first and falls back to the generic search', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          products: [],
        }),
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
      },
    ]);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('lc=ru'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'User-Agent': openFoodFactsClient.userAgent,
        }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.not.stringContaining('lc=ru'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'User-Agent': openFoodFactsClient.userAgent,
        }),
      }),
    );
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
    });
  });
});
