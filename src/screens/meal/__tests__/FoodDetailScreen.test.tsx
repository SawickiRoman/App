import React from 'react';
import { render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { FoodDetailScreen } from '../FoodDetailScreen';

jest.mock('react-native/Libraries/Modal/Modal', () => {
  const React = require('react');

  return {
    __esModule: true,
    default: ({ children, visible }: { children: React.ReactNode; visible: boolean }) =>
      visible ? <>{children}</> : null,
  };
});

jest.mock('../../../services/openFoodFacts', () => ({
  getProduct: jest.fn(),
}));

jest.mock('../../../services/curatedFoods', () => ({
  getCuratedById: jest.fn(),
  isCuratedId: jest.fn(() => false),
}));

jest.mock('../../../services/dayMeals', () => ({
  addMealToDay: jest.fn(),
}));

jest.mock('../../../services/localFoodIndex', () => ({
  remember: jest.fn(),
}));

jest.mock('../../../store/authStore', () => ({
  useAuthStore: (selector: (state: { user: { uid: string } }) => unknown) =>
    selector({ user: { uid: 'user-1' } }),
}));

describe('FoodDetailScreen', () => {
  const navigation = {
    popToTop: jest.fn(),
    getParent: jest.fn(() => ({ navigate: jest.fn() })),
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('shows a supplement badge next to the brand line', () => {
    const screen = render(
      <ThemeProvider>
        <FoodDetailScreen
          navigation={navigation as never}
          route={{
            key: 'FoodDetail',
            name: 'FoodDetail',
            params: {
              mealType: 'breakfast',
              productId: 'supplement-1',
              initialFood: {
                id: 'supplement-1',
                name: 'Whey Protein',
                brand: 'GoFit',
                imageUrl: null,
                nutritionPer100g: {
                  calories: 380,
                  proteinGrams: 80,
                  fatGrams: 6,
                  carbsGrams: 8,
                },
                isSelectable: true,
                classification: 'food',
                nonFoodReason: 'supplement',
              },
              skipLookup: true,
            },
          }}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText('Supplement')).toBeTruthy();
  });

  it('opens the manual nutrition editor immediately when requested by the barcode flow', () => {
    const screen = render(
      <ThemeProvider>
        <FoodDetailScreen
          navigation={navigation as never}
          route={{
            key: 'FoodDetail',
            name: 'FoodDetail',
            params: {
              mealType: 'snack',
              productId: 'non-food-1',
              initialFood: {
                id: 'non-food-1',
                name: 'Shampoo',
                brand: 'Care',
                imageUrl: null,
                nutritionPer100g: null,
                isSelectable: false,
                classification: 'non_food',
                nonFoodReason: 'cosmetic',
              },
              skipLookup: true,
              autoOpenNutritionEditor: true,
            },
          }}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText('Save Nutrition')).toBeTruthy();
    expect(
      screen.getByText(
        'Add calories, protein, fat, and carbs per 100 g for Shampoo so it can be logged.',
      ),
    ).toBeTruthy();
  });
});
