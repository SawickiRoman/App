import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { searchFood } from '../../../services/foodSearch';
import { savePremadeDish } from '../../../services/premadeDishes';
import { PremadeEditorScreen } from '../PremadeEditorScreen';
import type { FoodSearchSource } from '../../../services/foodSearch';

jest.mock('../../../services/foodSearch', () => ({
  searchFood: jest.fn(),
}));

jest.mock('../../../services/premadeDishes', () => ({
  calculatePremadeDishTotals: jest.fn((ingredients) => ({
    grams: ingredients.reduce(
      (total: number, ingredient: { grams: number }) => total + ingredient.grams,
      0,
    ),
    calories: 0,
    proteinGrams: 0,
    fatGrams: 0,
    carbsGrams: 0,
  })),
  savePremadeDish: jest.fn(),
}));

jest.mock('../../../store/authStore', () => ({
  useAuthStore: (selector: (state: { user: { uid: string } }) => unknown) =>
    selector({ user: { uid: 'user-1' } }),
}));

const sourceCases: [FoodSearchSource, string][] = [
  ['local_food', 'local-product'],
  ['curated_food', 'curated-product'],
  ['open_food_facts', 'off-product'],
];

describe('PremadeEditorScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    (savePremadeDish as jest.Mock).mockResolvedValue({});
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each(sourceCases)(
    'persists the %s source selected for a premade ingredient',
    async (source, productId) => {
      (searchFood as jest.Mock).mockResolvedValue({
        results: [
          {
            id: productId,
            source,
            food: {
              id: productId,
              name: `${source} chicken`,
              brand: null,
              imageUrl: null,
              nutritionPer100g: {
                calories: 165,
                proteinGrams: 31,
                fatGrams: 3.6,
                carbsGrams: 0,
              },
              isSelectable: true,
              classification: 'food',
            },
          },
        ],
        error: null,
      });
      const navigation = { goBack: jest.fn() };
      const screen = render(
        <ThemeProvider>
          <PremadeEditorScreen navigation={navigation} route={{}} />
        </ThemeProvider>,
      );

      const nameInput = screen.getByLabelText('Dish Name');
      const searchInput = screen.getByLabelText('e.g. chicken breast');
      fireEvent.changeText(nameInput, 'Chicken bowl');
      fireEvent.changeText(searchInput, 'chicken');
      await act(async () => {
        jest.advanceTimersByTime(300);
        await Promise.resolve();
      });
      fireEvent.press(screen.getByText(`${source} chicken`));
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Create New Meal' }));
      });

      expect(savePremadeDish).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          name: 'Chicken bowl',
          ingredients: [expect.objectContaining({ source, productId, grams: 100 })],
        }),
      );
      expect(navigation.goBack).toHaveBeenCalled();
    },
  );
});
