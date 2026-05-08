import { classifyProduct, type NonFoodReason } from '../openFoodFactsClassifier';

function expectClassification(
  product: Parameters<typeof classifyProduct>[0],
  classification: 'food' | 'non_food' | 'unknown',
  reason?: NonFoodReason,
) {
  expect(classifyProduct(product)).toEqual(
    reason ? { classification, reason } : { classification },
  );
}

describe('openFoodFactsClassifier', () => {
  it('treats product_type food as food even without tags', () => {
    expectClassification(
      {
        code: 'food-1',
        product_name: 'Yogurt',
        product_type: 'food',
      },
      'food',
    );
  });

  it('maps beauty product types to cosmetic non-food', () => {
    expectClassification(
      {
        code: 'beauty-1',
        product_name: 'Face cream',
        product_type: 'beauty',
      },
      'non_food',
      'cosmetic',
    );
  });

  it('maps petfood product types to pet-food non-food', () => {
    expectClassification(
      {
        code: 'pet-1',
        product_name: 'Dog kibble',
        product_type: 'petfood',
      },
      'non_food',
      'pet_food',
    );
  });

  it('treats cosmetic tags without a food-positive root as non-food', () => {
    expectClassification(
      {
        code: 'cosmetic-1',
        product_name: 'Soap',
        categories_tags: ['en:cosmetics'],
      },
      'non_food',
      'cosmetic',
    );
  });

  it('keeps cocoa butter style products when a food-positive root is present', () => {
    expectClassification(
      {
        code: 'food-cosmetic-1',
        product_name: 'Cocoa butter',
        categories_tags: ['en:cosmetics', 'en:fats'],
      },
      'food',
    );
  });

  it('does not let non-positive snack tags override pet-food evidence', () => {
    expectClassification(
      {
        code: 'dog-treat-1',
        product_name: 'Dog treats',
        categories_tags: ['en:pet-foods', 'en:snacks'],
      },
      'non_food',
      'pet_food',
    );
  });

  it('keeps supplements as food with a supplement reason', () => {
    expectClassification(
      {
        code: 'supplement-1',
        product_name: 'Whey protein',
        categories_tags: ['en:food-supplements'],
      },
      'food',
      'supplement',
    );
  });

  it('returns unknown when there are no category or product type signals', () => {
    expectClassification(
      {
        code: 'unknown-1',
        product_name: 'Mystery item',
      },
      'unknown',
    );
  });

  it('maps medical and household categories to non-food', () => {
    expectClassification(
      {
        code: 'medical-1',
        product_name: 'Cold medicine',
        categories_tags: ['en:medicines'],
      },
      'non_food',
      'medical',
    );

    expectClassification(
      {
        code: 'household-1',
        product_name: 'Dish soap',
        categories_tags: ['en:cleaning-products'],
      },
      'non_food',
      'household',
    );
  });
});
