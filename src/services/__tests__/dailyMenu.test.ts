import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DAILY_MENU_GENERATOR_VERSION,
  generateDailyMenu,
  generateDailyMenuAsync,
  getBasicDishCatalog,
  getDailyMenuForDate,
  getDailyMenuStorageKey,
  addDishToDailyMenu,
  removeMealFromDailyMenu,
  replaceDailyMenuMeal,
  type BasicDish,
} from '../dailyMenu';
import { calculateDailyMenuScore } from '../dailyMenuOptimizer';
import type { UserGoalTargets } from '../../types/firestore';
import he from '../../i18n/he.json';
import ru from '../../i18n/ru.json';

const goals: UserGoalTargets = {
  calories: 2000,
  proteinGrams: 140,
  fatGrams: 70,
  carbsGrams: 220,
  waterMl: 2500,
};

const dishes: BasicDish[] = [
  {
    id: 'oatmeal',
    category: 'Breakfast',
    name: 'Oatmeal',
    nutritionPer100g: { calories: 120, proteinGrams: 4, fatGrams: 3, carbsGrams: 19 },
  },
  {
    id: 'eggs',
    category: 'Breakfast',
    name: 'Eggs',
    nutritionPer100g: { calories: 160, proteinGrams: 10, fatGrams: 12, carbsGrams: 2 },
  },
  {
    id: 'chicken-rice',
    category: 'Lunch',
    name: 'Chicken rice',
    nutritionPer100g: { calories: 170, proteinGrams: 15, fatGrams: 4, carbsGrams: 20 },
  },
  {
    id: 'beef-stew',
    category: 'Main Course',
    name: 'Beef stew',
    nutritionPer100g: { calories: 180, proteinGrams: 14, fatGrams: 9, carbsGrams: 10 },
  },
  {
    id: 'chicken-curry',
    category: 'Main Course',
    name: 'Chicken curry',
    nutritionPer100g: { calories: 140, proteinGrams: 12, fatGrams: 6, carbsGrams: 8 },
  },
];

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('dailyMenu', () => {
  it('scores equal relative deviations equally across calories and every macro', () => {
    const target = { calories: 2000, proteinGrams: 100, fatGrams: 50, carbsGrams: 200 };

    expect(calculateDailyMenuScore({ ...target, calories: 2200 }, target)).toBeCloseTo(0.1);
    expect(calculateDailyMenuScore({ ...target, proteinGrams: 110 }, target)).toBeCloseTo(0.1);
    expect(calculateDailyMenuScore({ ...target, fatGrams: 55 }, target)).toBeCloseTo(0.1);
    expect(calculateDailyMenuScore({ ...target, carbsGrams: 220 }, target)).toBeCloseTo(0.1);
  });

  it('normalizes the bundled basic-dish catalog', () => {
    const catalog = getBasicDishCatalog();

    expect(catalog).toHaveLength(50);
    expect(catalog[0]).toEqual({
      id: 'oatmeal-with-milk',
      category: 'Breakfast',
      name: 'Oatmeal with milk',
      nutritionPer100g: {
        calories: 120,
        proteinGrams: 4,
        fatGrams: 3,
        carbsGrams: 19,
      },
    });
  });

  it('has Russian and Hebrew translations for every bundled dish', () => {
    const catalog = getBasicDishCatalog();

    for (const dish of catalog) {
      expect(ru.dailyMenu.dishes).toHaveProperty(dish.id);
      expect(he.dailyMenu.dishes).toHaveProperty(dish.id);
    }
  });

  it('generates a real-catalog menu close to calorie and macro goals', () => {
    const menu = generateDailyMenu({ dateKey: '2026-06-09', goals, random: () => 0 });

    expect(Math.abs(menu.totals.calories - goals.calories)).toBeLessThanOrEqual(
      goals.calories * 0.1,
    );
    expect(Math.abs(menu.totals.proteinGrams - goals.proteinGrams)).toBeLessThanOrEqual(
      goals.proteinGrams * 0.1,
    );
    expect(Math.abs(menu.totals.fatGrams - goals.fatGrams)).toBeLessThanOrEqual(
      goals.fatGrams * 0.1,
    );
    expect(Math.abs(menu.totals.carbsGrams - goals.carbsGrams)).toBeLessThanOrEqual(
      goals.carbsGrams * 0.1,
    );
  });

  it('generates the same deterministic menu asynchronously after yielding control', async () => {
    const timeoutSpy = jest.spyOn(global, 'setTimeout');
    const synchronous = generateDailyMenu({
      dateKey: '2026-06-09',
      dishes,
      goals,
      random: () => 0,
    });

    const asynchronous = await generateDailyMenuAsync({
      dateKey: '2026-06-09',
      dishes,
      goals,
      random: () => 0,
    });

    expect(asynchronous).toEqual({
      ...synchronous,
      generatedAt: expect.any(String),
      meals: synchronous.meals.map((meal) => ({
        ...meal,
        id: expect.any(String),
      })),
    });
    expect(timeoutSpy).toHaveBeenCalled();
    timeoutSpy.mockRestore();
  });

  it('cancels asynchronous generation before producing a menu', async () => {
    const controller = new AbortController();
    const generation = generateDailyMenuAsync({
      dateKey: '2026-06-09',
      goals,
      random: () => 0,
      signal: controller.signal,
    });

    controller.abort();

    await expect(generation).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('does not cache an asynchronously generated menu after cancellation', async () => {
    const controller = new AbortController();
    const storageKey = getDailyMenuStorageKey('uid-cancelled', '2026-06-09');
    const generation = getDailyMenuForDate({
      uid: 'uid-cancelled',
      dateKey: '2026-06-09',
      goals,
      random: () => 0,
      signal: controller.signal,
    });

    controller.abort();

    await expect(generation).rejects.toMatchObject({ name: 'AbortError' });
    expect(await AsyncStorage.getItem(storageKey)).toBeNull();
  });

  it('generates unique breakfast, lunch, and dinner suggestions scaled toward daily goals', () => {
    const menu = generateDailyMenu({
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0,
    });

    expect(menu.dateKey).toBe('2026-06-09');
    expect(menu.meals.map((meal) => meal.mealType)).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(new Set(menu.meals.map((meal) => meal.dish.id)).size).toBe(3);
    expect(menu.meals[0].dish.category).toBe('Breakfast');
    expect(['Lunch', 'Main Course']).toContain(menu.meals[1].dish.category);
    expect(menu.meals[2].dish.category).toBe('Main Course');
    expect(menu.meals.every((meal) => meal.grams >= 100 && meal.grams <= 700)).toBe(true);
    expect(menu.meals.every((meal) => meal.grams % 10 === 0)).toBe(true);
    expect(menu.targets).toEqual({
      calories: goals.calories,
      proteinGrams: goals.proteinGrams,
      fatGrams: goals.fatGrams,
      carbsGrams: goals.carbsGrams,
    });
    expect(menu.generatorVersion).toBe(DAILY_MENU_GENERATOR_VERSION);
    expect(Math.abs(menu.totals.calories - goals.calories)).toBeLessThanOrEqual(
      goals.calories * 0.1,
    );
  });

  it('optimizes the whole day instead of choosing the best calorie-scaled dish per meal', () => {
    const controlledGoals: UserGoalTargets = {
      calories: 1200,
      proteinGrams: 90,
      fatGrams: 40,
      carbsGrams: 120,
      waterMl: 2000,
    };
    const controlledDishes: BasicDish[] = [
      {
        id: 'carb-breakfast',
        category: 'Breakfast',
        name: 'Carb breakfast',
        nutritionPer100g: { calories: 200, proteinGrams: 5, fatGrams: 2, carbsGrams: 40 },
      },
      {
        id: 'protein-breakfast',
        category: 'Breakfast',
        name: 'Protein breakfast',
        nutritionPer100g: { calories: 200, proteinGrams: 25, fatGrams: 5, carbsGrams: 10 },
      },
      {
        id: 'carb-lunch',
        category: 'Lunch',
        name: 'Carb lunch',
        nutritionPer100g: { calories: 200, proteinGrams: 5, fatGrams: 2, carbsGrams: 40 },
      },
      {
        id: 'protein-main',
        category: 'Main Course',
        name: 'Protein main',
        nutritionPer100g: { calories: 200, proteinGrams: 25, fatGrams: 5, carbsGrams: 10 },
      },
      {
        id: 'balanced-main',
        category: 'Main Course',
        name: 'Balanced main',
        nutritionPer100g: { calories: 200, proteinGrams: 15, fatGrams: 8, carbsGrams: 20 },
      },
    ];

    const menu = generateDailyMenu({
      dateKey: '2026-06-09',
      goals: controlledGoals,
      dishes: controlledDishes,
      random: () => 0,
    });
    const calorieOnlyTotals = {
      calories: 1200,
      proteinGrams: 30,
      fatGrams: 12,
      carbsGrams: 240,
    };

    expect(calculateDailyMenuScore(menu.totals, menu.targets)).toBeLessThan(
      calculateDailyMenuScore(calorieOnlyTotals, menu.targets),
    );
  });

  it('adds an optional snack only when it materially improves the daily score', () => {
    const snackGoals: UserGoalTargets = {
      calories: 900,
      proteinGrams: 60,
      fatGrams: 30,
      carbsGrams: 90,
      waterMl: 2000,
    };
    const baseDishes: BasicDish[] = [
      {
        id: 'breakfast',
        category: 'Breakfast',
        name: 'Breakfast',
        nutritionPer100g: { calories: 100, proteinGrams: 10, fatGrams: 5, carbsGrams: 10 },
      },
      {
        id: 'lunch',
        category: 'Lunch',
        name: 'Lunch',
        nutritionPer100g: { calories: 100, proteinGrams: 10, fatGrams: 5, carbsGrams: 10 },
      },
      {
        id: 'dinner',
        category: 'Main Course',
        name: 'Dinner',
        nutritionPer100g: { calories: 100, proteinGrams: 10, fatGrams: 5, carbsGrams: 10 },
      },
    ];
    const helpfulSnack: BasicDish = {
      id: 'helpful-snack',
      category: 'Snacks',
      name: 'Helpful snack',
      nutritionPer100g: { calories: 100, proteinGrams: 0, fatGrams: 0, carbsGrams: 20 },
    };
    const unhelpfulSnack: BasicDish = {
      id: 'unhelpful-snack',
      category: 'Snacks',
      name: 'Unhelpful snack',
      nutritionPer100g: { calories: 100, proteinGrams: 10, fatGrams: 5, carbsGrams: 10 },
    };

    const improved = generateDailyMenu({
      dateKey: '2026-06-09',
      goals: snackGoals,
      dishes: [...baseDishes, helpfulSnack],
      random: () => 0,
    });
    const unchanged = generateDailyMenu({
      dateKey: '2026-06-09',
      goals: snackGoals,
      dishes: [...baseDishes, unhelpfulSnack],
      random: () => 0,
    });

    expect(improved.meals.some((meal) => meal.mealType === 'snack')).toBe(true);
    expect(unchanged.meals.some((meal) => meal.mealType === 'snack')).toBe(false);
  });

  it('reuses a cached menu for the same user and date', async () => {
    const first = await getDailyMenuForDate({
      uid: 'uid-1',
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0,
    });
    const second = await getDailyMenuForDate({
      uid: 'uid-1',
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0.99,
    });

    expect(second).toEqual(first);
    expect(
      await AsyncStorage.getItem(getDailyMenuStorageKey('uid-1', '2026-06-09')),
    ).not.toBeNull();
  });

  it('regenerates a cached menu when nutrition goals change', async () => {
    const first = await getDailyMenuForDate({
      uid: 'uid-1',
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0,
    });
    const changedGoals = { ...goals, proteinGrams: goals.proteinGrams + 25 };
    const second = await getDailyMenuForDate({
      uid: 'uid-1',
      dateKey: '2026-06-09',
      goals: changedGoals,
      dishes,
      random: () => 0,
    });

    expect(second.targets.proteinGrams).toBe(changedGoals.proteinGrams);
    expect(second.generatedAt).not.toBe(first.generatedAt);
  });

  it('uses randomness to choose among the best matching dishes when shuffling', () => {
    const first = generateDailyMenu({ dateKey: '2026-06-09', goals, dishes, random: () => 0 });
    const shuffled = generateDailyMenu({
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0.99,
    });

    expect(shuffled.meals.map((meal) => meal.dish.id)).not.toEqual(
      first.meals.map((meal) => meal.dish.id),
    );
    expect(calculateDailyMenuScore(shuffled.totals, shuffled.targets)).toBeLessThanOrEqual(
      calculateDailyMenuScore(first.totals, first.targets) + 0.1,
    );
  });

  it('regenerates a cached menu created by an older generator version', async () => {
    const storageKey = getDailyMenuStorageKey('uid-1', '2026-06-09');
    await AsyncStorage.setItem(
      storageKey,
      JSON.stringify({
        dateKey: '2026-06-09',
        generatedAt: '2026-06-09T08:00:00.000Z',
        generatorVersion: DAILY_MENU_GENERATOR_VERSION - 1,
        targets: {
          calories: goals.calories,
          proteinGrams: goals.proteinGrams,
          fatGrams: goals.fatGrams,
          carbsGrams: goals.carbsGrams,
        },
        meals: [],
        totals: { calories: 0, proteinGrams: 0, fatGrams: 0, carbsGrams: 0 },
      }),
    );

    const menu = await getDailyMenuForDate({
      uid: 'uid-1',
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0,
    });

    expect(menu.generatorVersion).toBe(DAILY_MENU_GENERATOR_VERSION);
    expect(menu.meals).not.toHaveLength(0);
  });

  it('generates and stores a separate menu for a new date', async () => {
    await getDailyMenuForDate({
      uid: 'uid-1',
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0,
    });

    const nextDay = await getDailyMenuForDate({
      uid: 'uid-1',
      dateKey: '2026-06-10',
      goals,
      dishes,
      random: () => 0.99,
    });

    expect(nextDay.dateKey).toBe('2026-06-10');
    expect(
      await AsyncStorage.getItem(getDailyMenuStorageKey('uid-1', '2026-06-10')),
    ).not.toBeNull();
  });

  it('replaces, removes, and adds dishes while keeping totals accurate', () => {
    const original = generateDailyMenu({
      dateKey: '2026-06-09',
      goals,
      dishes,
      random: () => 0,
    });
    const replaced = replaceDailyMenuMeal(original, original.meals[0].id, dishes[1]);
    const removed = removeMealFromDailyMenu(replaced, replaced.meals[1].id);
    const added = addDishToDailyMenu(removed, dishes[2], 'snack', 150);

    expect(replaced.meals[0]).toEqual(
      expect.objectContaining({
        mealType: 'breakfast',
        dish: dishes[1],
        grams: original.meals[0].grams,
      }),
    );
    expect(removed.meals).toHaveLength(2);
    expect(added.meals).toHaveLength(3);
    expect(added.meals[2]).toEqual(
      expect.objectContaining({
        mealType: 'snack',
        dish: dishes[2],
        grams: 150,
        nutrition: {
          calories: 255,
          proteinGrams: 23,
          fatGrams: 6,
          carbsGrams: 30,
        },
      }),
    );
    expect(added.totals).toEqual(
      added.meals.reduce(
        (total, meal) => ({
          calories: total.calories + meal.nutrition.calories,
          proteinGrams: total.proteinGrams + meal.nutrition.proteinGrams,
          fatGrams: total.fatGrams + meal.nutrition.fatGrams,
          carbsGrams: total.carbsGrams + meal.nutrition.carbsGrams,
        }),
        { calories: 0, proteinGrams: 0, fatGrams: 0, carbsGrams: 0 },
      ),
    );
  });
});
