import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { addMealToDay } from '../../../services/dayMeals';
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

  it('logs liquid foods in milliliters while preserving scaled nutrition math', async () => {
    const screen = render(
      <ThemeProvider>
        <FoodDetailScreen
          navigation={navigation as never}
          route={{
            key: 'FoodDetail',
            name: 'FoodDetail',
            params: {
              mealType: 'snack',
              productId: 'drink-1',
              initialFood: {
                id: 'drink-1',
                name: 'Orange Juice',
                brand: 'GoFit',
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
              },
              skipLookup: true,
            },
          }}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText('Portion (ml)')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Portion (ml)'), '250');
    expect(screen.getByText('Calories: 113 kcal')).toBeTruthy();
    expect(screen.getByText('Protein: 2 g')).toBeTruthy();
    expect(screen.getByText('Carbs: 26 g')).toBeTruthy();

    fireEvent.press(screen.getByText('Add to Log'));

    await waitFor(() =>
      expect(addMealToDay).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 'drink-1',
          grams: 250,
          servingAmount: 250,
          servingUnit: 'ml',
          nutritionPer100g: {
            calories: 45,
            proteinGrams: 0.7,
            fatGrams: 0.1,
            carbsGrams: 10.4,
          },
        }),
      ),
    );
  });
});
