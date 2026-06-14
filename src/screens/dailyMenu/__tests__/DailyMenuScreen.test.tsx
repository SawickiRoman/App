import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { spacing } from '../../../theme/tokens';
import { useAuthStore } from '../../../store/authStore';
import { DailyMenuScreen } from '../DailyMenuScreen';
import * as DailyMenuService from '../../../services/dailyMenu';
import { addMealToDay } from '../../../services/dayMeals';
import i18n from '../../../i18n';

jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});

jest.mock('../../../services/dailyMenu');
jest.mock('../../../services/dayMeals', () => ({ addMealToDay: jest.fn() }));

const dish = {
  id: 'oatmeal-with-milk',
  category: 'Breakfast' as const,
  name: 'Oatmeal with milk',
  nutritionPer100g: { calories: 120, proteinGrams: 4, fatGrams: 3, carbsGrams: 19 },
};
const menu = {
  dateKey: '2026-06-09',
  generatedAt: '2026-06-09T08:00:00.000Z',
  generatorVersion: 2,
  targets: { calories: 2000, proteinGrams: 140, fatGrams: 70, carbsGrams: 220 },
  meals: [
    {
      id: 'breakfast-oatmeal',
      mealType: 'breakfast' as const,
      dish,
      grams: 300,
      nutrition: { calories: 360, proteinGrams: 12, fatGrams: 9, carbsGrams: 57 },
    },
  ],
  totals: { calories: 360, proteinGrams: 12, fatGrams: 9, carbsGrams: 57 },
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(new Date('2026-06-09T12:00:00.000Z'));
  void i18n.changeLanguage('en');
  (DailyMenuService.getDailyMenuForDate as jest.Mock).mockResolvedValue(menu);
  (DailyMenuService.getBasicDishCatalog as jest.Mock).mockReturnValue([dish]);
  (DailyMenuService.generateDailyMenu as jest.Mock).mockReturnValue(menu);
  (DailyMenuService.saveDailyMenu as jest.Mock).mockResolvedValue(undefined);
  (addMealToDay as jest.Mock).mockResolvedValue(undefined);
  act(() => {
    useAuthStore.setState({
      user: { uid: 'uid-1' } as never,
      currentProfile: {
        goals: {
          calories: 2000,
          proteinGrams: 140,
          fatGrams: 70,
          carbsGrams: 220,
          waterMl: 2500,
        },
      } as never,
    });
  });
});

afterEach(() => {
  jest.useRealTimers();
  act(() => useAuthStore.getState().reset());
});

it('loads today’s menu, asks for a meal type, and logs a chosen portion', async () => {
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  fireEvent.press(screen.getByText('Register'));
  fireEvent.changeText(screen.getByLabelText('Portion weight in grams'), '250');
  fireEvent.press(screen.getByText('Dinner'));
  fireEvent.press(screen.getByText('Add meal'));

  await waitFor(() =>
    expect(addMealToDay).toHaveBeenCalledWith(
      expect.objectContaining({
        uid: 'uid-1',
        dateKey: '2026-06-09',
        mealType: 'dinner',
        productId: 'daily-menu-oatmeal-with-milk',
        source: 'curated_food',
        name: 'Oatmeal with milk',
        grams: 250,
        nutritionPer100g: dish.nutritionPer100g,
      }),
    ),
  );
});

it('does not show the Add New Meal button', async () => {
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());

  expect(screen.queryByText('Add New Meal')).toBeNull();
});

it('shows suggested calories and macros against their targets', async () => {
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());

  expect(screen.getByText('360 / 2000 kcal')).toBeTruthy();
  expect(screen.getByText('P 12 / 140g · F 9 / 70g · C 57 / 220g')).toBeTruthy();
});

it('displays an optimized optional snack', async () => {
  (DailyMenuService.getDailyMenuForDate as jest.Mock).mockResolvedValue({
    ...menu,
    meals: [
      ...menu.meals,
      {
        ...menu.meals[0],
        id: 'snack-oatmeal',
        mealType: 'snack',
      },
    ],
  });
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Snack')).toBeTruthy());
});

it('shows and logs translated dish names in Russian', async () => {
  await act(async () => {
    await i18n.changeLanguage('ru');
  });
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Овсяная каша с молоком')).toBeTruthy());
  fireEvent.press(screen.getByText('Записать'));
  fireEvent.press(screen.getByText('Добавить блюдо'));

  await waitFor(() =>
    expect(addMealToDay).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Овсяная каша с молоком',
      }),
    ),
  );
});

it('regenerates and saves the full menu when Shuffle All is pressed', async () => {
  const shuffledMenu = {
    ...menu,
    generatedAt: '2026-06-09T12:00:00.000Z',
    meals: [{ ...menu.meals[0], id: 'breakfast-shuffled' }],
  };
  (DailyMenuService.generateDailyMenu as jest.Mock).mockReturnValue(shuffledMenu);
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );
  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());

  fireEvent.press(screen.getByText('Shuffle All'));

  await waitFor(() =>
    expect(DailyMenuService.saveDailyMenu).toHaveBeenCalledWith('uid-1', shuffledMenu),
  );
});
