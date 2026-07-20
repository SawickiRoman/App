import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, PanResponder, StyleSheet } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { spacing } from '../../../theme/tokens';
import { useAuthStore } from '../../../store/authStore';
import { DailyMenuScreen } from '../DailyMenuScreen';
import * as DailyMenuService from '../../../services/dailyMenu';
import { getDailyMenuCatalogWithCache } from '../../../services/dailyMenuCatalog';
import { addMealToDay } from '../../../services/dayMeals';
import i18n from '../../../i18n';

const mockModal = jest.fn(
  ({ children, visible }: { children: React.ReactNode; visible: boolean }) =>
    visible ? <>{children}</> : null,
);

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: jest.fn(() => true),
}));

jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  default: (props: { children: React.ReactNode; visible: boolean }) => mockModal(props),
}));

jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
    useSafeAreaInsets: () => ({ bottom: 0 }),
  };
});

jest.mock('../../../services/dailyMenu');
jest.mock('../../../services/dailyMenuCatalog', () => ({
  getDailyMenuCatalogWithCache: jest.fn(),
}));
jest.mock('../../../services/dayMeals', () => ({ addMealToDay: jest.fn() }));

const dish = {
  id: 'oatmeal-with-milk',
  category: 'Breakfast' as const,
  name: 'Oatmeal with milk',
  nutritionPer100g: { calories: 120, proteinGrams: 4, fatGrams: 3, carbsGrams: 19 },
  ingredients: [
    { name: 'Oats', quantityText: '40 g' },
    { name: 'Milk', quantityText: '120 ml' },
  ],
  source: 'food-com',
  sourceRecipeId: 'recipe-1',
  hasIngredientWeights: false,
  dataVersion: 1,
};
const replacementDish = {
  ...dish,
  id: 'tofu-bowl',
  name: 'Tofu bowl',
  nutritionPer100g: { calories: 140, proteinGrams: 11, fatGrams: 7, carbsGrams: 9 },
};
const unchangedDish = {
  ...dish,
  id: 'salmon-bowl',
  name: 'Salmon bowl',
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
    {
      id: 'lunch-salmon',
      mealType: 'lunch' as const,
      dish: unchangedDish,
      grams: 250,
      nutrition: { calories: 300, proteinGrams: 10, fatGrams: 8, carbsGrams: 48 },
    },
  ],
  totals: { calories: 660, proteinGrams: 22, fatGrams: 17, carbsGrams: 105 },
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockModal.mockClear();
  jest.useFakeTimers().setSystemTime(new Date('2026-06-09T12:00:00.000Z'));
  void i18n.changeLanguage('en');
  (DailyMenuService.getDailyMenuForDate as jest.Mock).mockResolvedValue(menu);
  (DailyMenuService.getBasicDishCatalog as jest.Mock).mockReturnValue([dish]);
  (getDailyMenuCatalogWithCache as jest.Mock).mockResolvedValue([dish]);
  (DailyMenuService.generateDailyMenu as jest.Mock).mockReturnValue(menu);
  (DailyMenuService.generateDailyMenuAsync as jest.Mock).mockResolvedValue(menu);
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
  expect(getDailyMenuCatalogWithCache).toHaveBeenCalled();
  expect(DailyMenuService.getDailyMenuForDate).toHaveBeenCalledWith(
    expect.objectContaining({ dishes: [dish] }),
  );
  fireEvent.press(screen.getAllByText('Register').at(0)!);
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

it('keeps the registering meal snapshot until a pending registration settles', async () => {
  const pendingRegistration = createDeferred<void>();
  (addMealToDay as jest.Mock).mockReturnValue(pendingRegistration.promise);
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  fireEvent.press(screen.getAllByText('Register').at(0)!);
  fireEvent.press(screen.getByText('Add meal'));

  await waitFor(() => expect(addMealToDay).toHaveBeenCalledTimes(1));
  await act(async () => {
    pendingRegistration.resolve(undefined);
    await pendingRegistration.promise;
  });

  expect(addMealToDay).toHaveBeenCalledTimes(1);
  expect(addMealToDay).toHaveBeenCalledWith(
    expect.objectContaining({ productId: 'daily-menu-oatmeal-with-milk' }),
  );
  act(() => jest.advanceTimersByTime(200));
  expect(screen.queryByText('Add meal')).toBeNull();
});

it('opens a meal detail view with ingredient count and ingredient names', async () => {
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  fireEvent.press(screen.getByText('Oatmeal with milk'));

  expect(screen.getAllByText('2 ingredients').length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText('40 g Oats')).toBeTruthy();
  expect(screen.getByText('120 ml Milk')).toBeTruthy();
  expect(
    screen.queryByText('Ingredient quantities are not available for this dish yet.'),
  ).toBeNull();
});

it('shows ingredient count on the meal card before opening details', async () => {
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());

  expect(screen.getAllByText('2 ingredients').at(0)).toBeTruthy();
});

it('shows an unavailable ingredient message when details are missing', async () => {
  (DailyMenuService.getDailyMenuForDate as jest.Mock).mockResolvedValueOnce({
    ...menu,
    meals: [{ ...menu.meals[0], dish: { ...dish, ingredients: [] } }],
  });
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  fireEvent.press(screen.getByText('Oatmeal with milk'));

  expect(screen.getByText('Ingredient list unavailable.')).toBeTruthy();
});

it('does not open meal details when an action button is pressed', async () => {
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  fireEvent.press(screen.getAllByText('Change').at(0)!);

  expect(screen.queryByText('40 g Oats')).toBeNull();
  expect(
    screen.queryByText('Ingredient quantities are not available for this dish yet.'),
  ).toBeNull();
});

it('closes ingredient details through Cancel, the backdrop, and the Android close request', async () => {
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());

  const closeAndSettle = () => {
    act(() => jest.advanceTimersByTime(200));
    expect(screen.queryByText('40 g Oats')).toBeNull();
  };

  fireEvent.press(screen.getByText('Oatmeal with milk'));
  fireEvent.press(screen.getByText('Cancel'));
  closeAndSettle();

  fireEvent.press(screen.getByText('Oatmeal with milk'));
  fireEvent.press(screen.getByTestId('app-bottom-sheet-backdrop'));
  closeAndSettle();

  fireEvent.press(screen.getByText('Oatmeal with milk'));
  const modalProps = mockModal.mock.calls.at(-1)?.[0] as unknown as {
    onRequestClose: () => void;
  };
  act(() => modalProps.onRequestClose());
  closeAndSettle();
});

it('closes ingredient details when swiped down', async () => {
  let panConfig: Parameters<typeof PanResponder.create>[0] | undefined;
  const panSpy = jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
    panConfig = config;
    return { panHandlers: {} } as never;
  });
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  fireEvent.press(screen.getByText('Oatmeal with milk'));
  expect(screen.getByText('40 g Oats')).toBeTruthy();
  act(() => {
    panConfig?.onPanResponderRelease?.({} as never, { dy: 73, vy: 0 } as never);
    jest.advanceTimersByTime(200);
  });

  expect(screen.queryByText('40 g Oats')).toBeNull();
  panSpy.mockRestore();
});

it('opens an explicit replacement mode, cancels without changing the menu, and replaces only the selected meal', async () => {
  (getDailyMenuCatalogWithCache as jest.Mock).mockResolvedValue([dish, replacementDish]);
  (DailyMenuService.replaceDailyMenuMeal as jest.Mock).mockImplementation(
    (currentMenu, mealId, nextDish) => ({
      ...currentMenu,
      meals: currentMenu.meals.map((meal: (typeof menu)['meals'][number]) =>
        meal.id === mealId ? { ...meal, dish: nextDish } : meal,
      ),
    }),
  );
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  fireEvent.press(screen.getAllByText('Change').at(0)!);

  expect(screen.getByText('Replacing Breakfast')).toBeTruthy();
  expect(screen.getByText('Cancel replacement')).toBeTruthy();
  fireEvent.press(screen.getByText('Cancel replacement'));
  expect(screen.queryByText('Replacing Breakfast')).toBeNull();
  expect(DailyMenuService.saveDailyMenu).not.toHaveBeenCalled();

  fireEvent.press(screen.getAllByText('Change').at(0)!);
  fireEvent.changeText(screen.getByLabelText('Search daily menu dishes'), 'tofu');
  fireEvent.press(screen.getByText('Tofu bowl'));

  await waitFor(() =>
    expect(DailyMenuService.saveDailyMenu).toHaveBeenCalledWith(
      'uid-1',
      expect.objectContaining({
        meals: [
          expect.objectContaining({ id: 'breakfast-oatmeal', dish: replacementDish }),
          expect.objectContaining({ id: 'lunch-salmon', dish: unchangedDish }),
        ],
      }),
    ),
  );
  expect(screen.queryByText('Replacing Breakfast')).toBeNull();
});

it('shows the header and a menu-only loading state before generation finishes', () => {
  const pendingMenu = createDeferred<typeof menu>();
  (DailyMenuService.getDailyMenuForDate as jest.Mock).mockReturnValue(pendingMenu.promise);

  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  expect(screen.getByText('Daily Menu')).toBeTruthy();
  expect(
    screen.getByText('Suggestions scaled toward your daily calorie and macro goals.'),
  ).toBeTruthy();
  expect(screen.getByText('Preparing your daily menu...')).toBeTruthy();
  expect(screen.queryByLabelText('Search daily menu dishes')).toBeNull();
  expect(screen.queryByText('Shuffle All')).toBeNull();
});

it('keeps the header visible and retries after menu loading fails', async () => {
  (DailyMenuService.getDailyMenuForDate as jest.Mock)
    .mockRejectedValueOnce(new Error('generation failed'))
    .mockResolvedValueOnce(menu);

  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() =>
    expect(screen.getByText("We couldn't prepare your daily menu.")).toBeTruthy(),
  );
  expect(screen.getByText('Daily Menu')).toBeTruthy();

  fireEvent.press(screen.getByText('Retry'));

  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());
  expect(DailyMenuService.getDailyMenuForDate).toHaveBeenCalledTimes(2);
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

  expect(screen.getByText('660 / 2000 kcal')).toBeTruthy();
  expect(screen.getByText('P 22 / 140g · F 17 / 70g · C 105 / 220g')).toBeTruthy();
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
  fireEvent.press(screen.getAllByText('Записать').at(0)!);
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
  (DailyMenuService.generateDailyMenuAsync as jest.Mock).mockResolvedValue(shuffledMenu);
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

it('keeps the current menu visible and ignores duplicate presses while shuffling', async () => {
  const pendingShuffle = createDeferred<typeof menu>();
  (DailyMenuService.generateDailyMenuAsync as jest.Mock).mockReturnValue(pendingShuffle.promise);
  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );
  await waitFor(() => expect(screen.getByText('Oatmeal with milk')).toBeTruthy());

  fireEvent.press(screen.getByText('Shuffle All'));
  fireEvent.press(screen.getByText('Shuffle All'));

  expect(screen.getByText('Oatmeal with milk')).toBeTruthy();
  expect(screen.getByLabelText('Updating daily menu')).toBeTruthy();
  expect(DailyMenuService.generateDailyMenuAsync).toHaveBeenCalledTimes(1);

  await act(async () => {
    pendingShuffle.resolve(menu);
    await pendingShuffle.promise;
  });
});

it('cancels loading without showing an error when the screen unmounts', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert');
  let receivedSignal: AbortSignal | undefined;
  (DailyMenuService.getDailyMenuForDate as jest.Mock).mockImplementation(
    ({ signal }: { signal?: AbortSignal }) => {
      receivedSignal = signal;
      return new Promise((_, reject) => {
        signal?.addEventListener('abort', () => {
          const error = new Error('cancelled');
          error.name = 'AbortError';
          reject(error);
        });
      });
    },
  );

  const screen = render(
    <ThemeProvider>
      <DailyMenuScreen />
    </ThemeProvider>,
  );

  await waitFor(() => expect(receivedSignal).toBeDefined());
  screen.unmount();

  await act(async () => {
    await Promise.resolve();
  });
  expect(receivedSignal?.aborted).toBe(true);
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});
