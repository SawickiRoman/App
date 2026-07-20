import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { PermissionsAndroid, Platform } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { SpeechFoodSearchScreen } from '../SpeechFoodSearchScreen';
import { addMealsToDay } from '../../../services/dayMeals';
import { remember } from '../../../services/localFoodIndex';
import { resolveFoodSpeechItems } from '../../../services/foodSpeechSearch';
import { getPremadeDishesWithCache } from '../../../services/premadeDishes';
import * as speechRecognition from '../../../services/speechRecognition';

let mockSpeechRecognitionListeners: speechRecognition.SpeechRecognitionListeners | null = null;

jest.mock('../../../services/dayMeals', () => ({
  addMealsToDay: jest.fn(),
}));

jest.mock('../../../services/localFoodIndex', () => ({
  remember: jest.fn(),
}));

jest.mock('../../../services/foodSpeechSearch', () => ({
  resolveFoodSpeechItems: jest.fn(),
}));

jest.mock('../../../services/premadeDishes', () => ({
  getPremadeDishesWithCache: jest.fn(),
}));

jest.mock('../../../services/speechRecognition', () => ({
  addSpeechRecognitionListeners: jest.fn((listeners) => {
    mockSpeechRecognitionListeners = listeners;
    return jest.fn();
  }),
  cancelListening: jest.fn(),
  checkRecognitionSupport: jest.fn(),
  isSpeechRecognitionAvailable: jest.fn(),
  openSpeechSettings: jest.fn(),
  requestModelDownload: jest.fn(),
  startListening: jest.fn(),
  stopListening: jest.fn(),
}));

jest.mock('../../../store/authStore', () => ({
  useAuthStore: (selector: (state: { user: { uid: string } }) => unknown) =>
    selector({ user: { uid: 'user-1' } }),
}));

const riceFood = {
  id: 'gofit-rice',
  name: 'Rice',
  brand: null,
  imageUrl: null,
  nutritionPer100g: {
    calories: 130,
    proteinGrams: 2.7,
    fatGrams: 0.3,
    carbsGrams: 28,
  },
  isSelectable: true,
  classification: 'food' as const,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });

  return { promise, resolve };
}

function renderScreen() {
  const parentNavigate = jest.fn();
  const navigation = {
    popToTop: jest.fn(),
    getParent: jest.fn(() => ({ navigate: parentNavigate })),
  };

  const screen = render(
    <ThemeProvider>
      <SpeechFoodSearchScreen
        navigation={navigation as never}
        route={{
          key: 'SpeechFoodSearch',
          name: 'SpeechFoodSearch',
          params: { mealType: 'lunch' },
        }}
      />
    </ThemeProvider>,
  );

  return { screen, navigation, parentNavigate };
}

async function withLanguage(language: string, callback: () => Promise<void>) {
  const i18n = require('../../../i18n').default;
  const previousLanguage = i18n.language;

  try {
    await act(async () => {
      await i18n.changeLanguage(language);
    });
    await callback();
  } finally {
    await act(async () => {
      await i18n.changeLanguage(previousLanguage);
    });
  }
}

describe('SpeechFoodSearchScreen', () => {
  let originalPlatform: PropertyDescriptor | undefined;

  beforeAll(() => {
    originalPlatform = Object.getOwnPropertyDescriptor(Platform, 'OS');
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      get: () => 'android',
    });
  });

  afterAll(() => {
    if (originalPlatform) {
      Object.defineProperty(Platform, 'OS', originalPlatform);
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockSpeechRecognitionListeners = null;
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    (speechRecognition.isSpeechRecognitionAvailable as jest.Mock).mockResolvedValue(true);
    (speechRecognition.checkRecognitionSupport as jest.Mock).mockResolvedValue({
      available: true,
      onDevice: true,
      languageStatus: 'installed',
    });
    (speechRecognition.requestModelDownload as jest.Mock).mockResolvedValue(false);
    (speechRecognition.openSpeechSettings as jest.Mock).mockResolvedValue(undefined);
    (speechRecognition.startListening as jest.Mock).mockResolvedValue({ onDevice: true });
    (speechRecognition.stopListening as jest.Mock).mockResolvedValue(undefined);
    (addMealsToDay as jest.Mock).mockResolvedValue([]);
    (remember as jest.Mock).mockResolvedValue(undefined);
    (getPremadeDishesWithCache as jest.Mock).mockResolvedValue([]);
  });

  it('disables confirmation while any recognized item is unmatched', async () => {
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([
      {
        parsed: {
          rawText: '100 g mystery',
          query: 'mystery',
          quantity: { kind: 'grams', grams: 100 },
          brand: null,
          warnings: [],
        },
        status: 'unmatched',
        matches: [],
        selectedMatch: null,
      },
    ]);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());

    fireEvent.changeText(screen.getByLabelText('Speech transcript field'), '100 g mystery');
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    expect(await screen.findByText('Needs attention')).toBeTruthy();
    expect(screen.getByLabelText('Add 1 item').props.accessibilityState.disabled).toBe(true);
  });

  it('reviews cleaned multi-item voice transcripts', async () => {
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([]);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());

    fireEvent.changeText(
      screen.getByLabelText('Speech transcript field'),
      'Um buy apples bananas and milk',
    );
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    await waitFor(() =>
      expect(resolveFoodSpeechItems).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            rawText: 'apples',
            query: 'apples',
            quantity: { kind: 'unspecified' },
            warnings: ['missing_quantity'],
          }),
          expect.objectContaining({
            rawText: 'bananas',
            query: 'bananas',
            quantity: { kind: 'unspecified' },
            warnings: ['missing_quantity'],
          }),
          expect.objectContaining({
            rawText: 'milk',
            query: 'milk',
            quantity: { kind: 'unspecified' },
            warnings: ['missing_quantity'],
          }),
        ],
        expect.objectContaining({
          language: 'en',
          mealType: 'lunch',
        }),
      ),
    );
  });

  it('logs all matched speech items after review confirmation', async () => {
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([
      {
        parsed: {
          rawText: '200 g rice',
          query: 'rice',
          quantity: { kind: 'grams', grams: 200 },
          brand: null,
          warnings: [],
        },
        status: 'matched',
        matches: [{ food: riceFood, source: 'curated_food' }],
        selectedMatch: { food: riceFood, source: 'curated_food' },
      },
    ]);

    const { screen, navigation, parentNavigate } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());

    fireEvent.changeText(screen.getByLabelText('Speech transcript field'), '200 g rice');
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });
    await act(async () => {
      fireEvent.press(await screen.findByText('Add 1 item'));
    });

    expect(addMealsToDay).toHaveBeenCalledWith({
      uid: 'user-1',
      dateKey: expect.any(String),
      meals: [
        {
          mealType: 'lunch',
          productId: 'gofit-rice',
          name: 'Rice',
          brand: null,
          imageUrl: null,
          grams: 200,
          nutritionPer100g: riceFood.nutritionPer100g,
          source: 'curated_food',
        },
      ],
    });
    expect(remember).toHaveBeenCalledWith(riceFood, 'lunch', expect.any(Number));
    expect(navigation.popToTop).toHaveBeenCalled();
    expect(parentNavigate).toHaveBeenCalledWith('Dashboard');
  });

  it('keeps match choices independent for pork belly and noodles review items', async () => {
    const porkBellyFood = { ...riceFood, id: 'pork-belly', name: 'Pork belly' };
    const alternatePorkBellyFood = { ...riceFood, id: 'pork-belly-alt', name: 'Lean pork belly' };
    const noodlesFood = { ...riceFood, id: 'noodles', name: 'Noodles' };
    const alternateNoodlesFood = { ...riceFood, id: 'noodles-alt', name: 'Rice noodles' };
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([
      {
        parsed: {
          rawText: 'pork belly',
          query: 'pork belly',
          quantity: { kind: 'unspecified' },
          brand: null,
          warnings: ['missing_quantity'],
        },
        status: 'matched',
        matches: [
          { food: porkBellyFood, source: 'local_food' },
          { food: alternatePorkBellyFood, source: 'curated_food' },
        ],
        selectedMatch: { food: porkBellyFood, source: 'local_food' },
      },
      {
        parsed: {
          rawText: 'noodles',
          query: 'noodles',
          quantity: { kind: 'unspecified' },
          brand: null,
          warnings: ['missing_quantity'],
        },
        status: 'matched',
        matches: [
          { food: noodlesFood, source: 'local_food' },
          { food: alternateNoodlesFood, source: 'curated_food' },
        ],
        selectedMatch: { food: noodlesFood, source: 'local_food' },
      },
    ]);
    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());
    fireEvent.changeText(
      screen.getByLabelText('Speech transcript field'),
      'pork belly with noodles',
    );
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });
    fireEvent.press(await screen.findByText('Lean pork belly'));
    fireEvent.press(screen.getByText('Rice noodles'));
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Add 2 items'));
    });

    expect(addMealsToDay).toHaveBeenCalledWith(
      expect.objectContaining({
        meals: [
          expect.objectContaining({ productId: 'pork-belly-alt', source: 'curated_food' }),
          expect.objectContaining({ productId: 'noodles-alt', source: 'curated_food' }),
        ],
      }),
    );
  });

  it('preserves edited grams when searching again with an edited food query', async () => {
    const brownRiceFood = {
      ...riceFood,
      id: 'gofit-brown-rice',
      name: 'Brown Rice',
    };
    (resolveFoodSpeechItems as jest.Mock)
      .mockResolvedValueOnce([
        {
          parsed: {
            rawText: '200 g rice',
            query: 'rice',
            quantity: { kind: 'grams', grams: 200 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: riceFood, source: 'curated_food' }],
          selectedMatch: { food: riceFood, source: 'curated_food' },
        },
      ])
      .mockResolvedValueOnce([
        {
          parsed: {
            rawText: '200 g rice',
            query: 'brown rice',
            quantity: { kind: 'grams', grams: 200 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: brownRiceFood, source: 'curated_food' }],
          selectedMatch: { food: brownRiceFood, source: 'curated_food' },
        },
      ]);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText('Speech transcript field'), '200 g rice');
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    fireEvent.changeText(screen.getByDisplayValue('200'), '250');
    fireEvent.changeText(screen.getByDisplayValue('rice'), 'brown rice');
    await act(async () => {
      fireEvent.press(screen.getByText('Search Again'));
    });

    expect(await screen.findByText('Brown Rice')).toBeTruthy();
    expect(screen.getByDisplayValue('250')).toBeTruthy();
  });

  it('ignores a pending Search Again result after its review item is removed', async () => {
    const pendingSearch = deferred<unknown[]>();
    const chickenFood = { ...riceFood, id: 'gofit-chicken', name: 'Chicken' };
    const updatedRiceFood = { ...riceFood, id: 'gofit-updated-rice', name: 'Updated Rice' };
    (resolveFoodSpeechItems as jest.Mock)
      .mockResolvedValueOnce([
        {
          parsed: {
            rawText: '200 g rice',
            query: 'rice',
            quantity: { kind: 'grams', grams: 200 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: riceFood, source: 'curated_food' }],
          selectedMatch: { food: riceFood, source: 'curated_food' },
        },
        {
          parsed: {
            rawText: '100 g chicken',
            query: 'chicken',
            quantity: { kind: 'grams', grams: 100 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: chickenFood, source: 'curated_food' }],
          selectedMatch: { food: chickenFood, source: 'curated_food' },
        },
      ])
      .mockReturnValueOnce(pendingSearch.promise);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());
    fireEvent.changeText(
      screen.getByLabelText('Speech transcript field'),
      '200 g rice and 100 g chicken',
    );
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    fireEvent.press(screen.getAllByText('Search Again')[0]);
    fireEvent.press(screen.getAllByText('Remove')[0]);

    await act(async () => {
      pendingSearch.resolve([
        {
          parsed: {
            rawText: '200 g rice',
            query: 'rice',
            quantity: { kind: 'grams', grams: 200 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: updatedRiceFood, source: 'curated_food' }],
          selectedMatch: { food: updatedRiceFood, source: 'curated_food' },
        },
      ]);
      await pendingSearch.promise;
    });

    expect(screen.getByDisplayValue('chicken')).toBeTruthy();
    expect(screen.getByText('Chicken')).toBeTruthy();
    expect(screen.queryByText('Updated Rice')).toBeNull();
  });

  it('ignores an older Search Again result when a newer search finishes first', async () => {
    const olderSearch = deferred<unknown[]>();
    const newerSearch = deferred<unknown[]>();
    const brownRiceFood = { ...riceFood, id: 'gofit-brown-rice', name: 'Brown Rice' };
    const wildRiceFood = { ...riceFood, id: 'gofit-wild-rice', name: 'Wild Rice' };
    (resolveFoodSpeechItems as jest.Mock)
      .mockResolvedValueOnce([
        {
          parsed: {
            rawText: '200 g rice',
            query: 'rice',
            quantity: { kind: 'grams', grams: 200 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: riceFood, source: 'curated_food' }],
          selectedMatch: { food: riceFood, source: 'curated_food' },
        },
      ])
      .mockReturnValueOnce(olderSearch.promise)
      .mockReturnValueOnce(newerSearch.promise);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText('Speech transcript field'), '200 g rice');
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    fireEvent.changeText(screen.getByDisplayValue('rice'), 'brown rice');
    fireEvent.press(screen.getByText('Search Again'));
    fireEvent.changeText(screen.getByDisplayValue('brown rice'), 'wild rice');
    fireEvent.press(screen.getByText('Search Again'));

    await act(async () => {
      newerSearch.resolve([
        {
          parsed: {
            rawText: '200 g rice',
            query: 'wild rice',
            quantity: { kind: 'grams', grams: 200 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: wildRiceFood, source: 'curated_food' }],
          selectedMatch: { food: wildRiceFood, source: 'curated_food' },
        },
      ]);
      await newerSearch.promise;
    });
    expect(await screen.findByText('Wild Rice')).toBeTruthy();

    await act(async () => {
      olderSearch.resolve([
        {
          parsed: {
            rawText: '200 g rice',
            query: 'brown rice',
            quantity: { kind: 'grams', grams: 200 },
            brand: null,
            warnings: [],
          },
          status: 'matched',
          matches: [{ food: brownRiceFood, source: 'curated_food' }],
          selectedMatch: { food: brownRiceFood, source: 'curated_food' },
        },
      ]);
      await olderSearch.promise;
    });

    expect(screen.getByText('Wild Rice')).toBeTruthy();
    expect(screen.getByDisplayValue('wild rice')).toBeTruthy();
    expect(screen.queryByText('Brown Rice')).toBeNull();
  });

  it('logs multiple spoken portions of a saved dish using its configured weight', async () => {
    const dish = {
      id: 'dish-1',
      name: 'Chicken Bowl',
      ingredients: [],
      totals: {
        grams: 350,
        calories: 500,
        proteinGrams: 40,
        fatGrams: 12,
        carbsGrams: 55,
      },
      createdAt: 'created',
      updatedAt: 'updated',
    };
    (getPremadeDishesWithCache as jest.Mock).mockResolvedValue([dish]);
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([
      {
        parsed: {
          rawText: '2 portions chicken bowl',
          query: 'chicken bowl',
          quantity: { kind: 'portions', portions: 2 },
          brand: null,
          warnings: [],
        },
        status: 'matched',
        matches: [{ source: 'premade', dish }],
        selectedMatch: { source: 'premade', dish },
      },
    ]);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());
    fireEvent.changeText(
      screen.getByLabelText('Speech transcript field'),
      '2 portions chicken bowl',
    );
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    expect(screen.getByDisplayValue('700')).toBeTruthy();
    fireEvent.changeText(screen.getByDisplayValue('700'), '600');
    await act(async () => {
      fireEvent.press(await screen.findByText('Add 1 item'));
    });

    expect(resolveFoodSpeechItems).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({
        premadeDishes: [dish],
      }),
    );
    expect(addMealsToDay).toHaveBeenCalledWith({
      uid: 'user-1',
      dateKey: expect.any(String),
      meals: [
        {
          mealType: 'lunch',
          source: 'premade',
          dishId: 'dish-1',
          dish,
          grams: 600,
        },
      ],
    });
    expect(remember).not.toHaveBeenCalled();
  });

  it('continues ordinary speech search when saved dishes cannot load', async () => {
    (getPremadeDishesWithCache as jest.Mock).mockRejectedValue(new Error('offline'));
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([]);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText('Speech transcript field'), 'rice');
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    expect(resolveFoodSpeechItems).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({
        premadeDishes: [],
      }),
    );
  });

  it('defaults an unquantified saved dish to its full configured weight', async () => {
    const dish = {
      id: 'dish-1',
      name: 'Chicken Bowl',
      ingredients: [],
      totals: {
        grams: 350,
        calories: 500,
        proteinGrams: 40,
        fatGrams: 12,
        carbsGrams: 55,
      },
      createdAt: 'created',
      updatedAt: 'updated',
    };
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([
      {
        parsed: {
          rawText: 'chicken bowl',
          query: 'chicken bowl',
          quantity: { kind: 'unspecified' },
          brand: null,
          warnings: ['missing_quantity'],
        },
        status: 'matched',
        matches: [{ source: 'premade', dish }],
        selectedMatch: { source: 'premade', dish },
      },
    ]);

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Start speaking')).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText('Speech transcript field'), 'chicken bowl');
    await act(async () => {
      fireEvent.press(screen.getByText('Review transcript'));
    });

    expect(screen.getByDisplayValue('350')).toBeTruthy();
  });

  it('uses online Hebrew recognition without offering offline model guidance', async () => {
    await withLanguage('he', async () => {
      (speechRecognition.checkRecognitionSupport as jest.Mock).mockResolvedValue({
        available: false,
        onDevice: false,
        languageStatus: 'unsupported',
        reason: 'language_not_supported',
      });

      const { screen } = renderScreen();

      await waitFor(() => expect(screen.getByText('התחלת דיבור')).toBeTruthy());
      await act(async () => {
        fireEvent.press(screen.getByText('התחלת דיבור'));
      });

      expect(speechRecognition.checkRecognitionSupport).toHaveBeenCalledWith({
        languageTag: 'he-IL',
        preferOnDevice: false,
      });
      expect(speechRecognition.startListening).not.toHaveBeenCalled();
      expect(await screen.findByText('לא הצלחנו לזהות את הדיבור. נסה שוב.')).toBeTruthy();
      expect(screen.queryByText('שפת הדיבור במצב לא מקוון אינה מוכנה')).toBeNull();
      expect(screen.queryByText('פתיחת הגדרות דיבור')).toBeNull();
      expect(speechRecognition.requestModelDownload).not.toHaveBeenCalled();
      expect(speechRecognition.openSpeechSettings).not.toHaveBeenCalled();
    });
  });

  it('starts Hebrew recognition with the default network-capable recognizer', async () => {
    await withLanguage('he', async () => {
      (speechRecognition.checkRecognitionSupport as jest.Mock).mockResolvedValue({
        available: true,
        onDevice: false,
        languageStatus: 'online',
      });
      (speechRecognition.startListening as jest.Mock).mockResolvedValue({ onDevice: false });

      const { screen } = renderScreen();

      await waitFor(() => expect(screen.getByText('התחלת דיבור')).toBeTruthy());
      await act(async () => {
        fireEvent.press(screen.getByText('התחלת דיבור'));
      });

      expect(speechRecognition.startListening).toHaveBeenCalledWith({
        languageTag: 'he-IL',
        preferOnDevice: false,
      });
    });
  });

  it('attempts Hebrew recognition when online support cannot be determined', async () => {
    await withLanguage('he', async () => {
      (speechRecognition.checkRecognitionSupport as jest.Mock).mockResolvedValue({
        available: false,
        onDevice: false,
        languageStatus: 'unknown',
        reason: 'client',
      });
      (speechRecognition.startListening as jest.Mock).mockResolvedValue({ onDevice: false });

      const { screen } = renderScreen();

      await waitFor(() => expect(screen.getByText('התחלת דיבור')).toBeTruthy());
      await act(async () => {
        fireEvent.press(screen.getByText('התחלת דיבור'));
      });

      expect(speechRecognition.startListening).toHaveBeenCalledWith({
        languageTag: 'he-IL',
        preferOnDevice: false,
      });
      expect(screen.queryByText('שפת הדיבור במצב לא מקוון אינה מוכנה')).toBeNull();
      expect(screen.queryByText('פתיחת הגדרות דיבור')).toBeNull();
      expect(speechRecognition.requestModelDownload).not.toHaveBeenCalled();
      expect(speechRecognition.openSpeechSettings).not.toHaveBeenCalled();
    });
  });

  it('shows a generic localized failure for runtime Hebrew language errors', async () => {
    await withLanguage('he', async () => {
      const { screen } = renderScreen();

      await waitFor(() => expect(screen.getByText('התחלת דיבור')).toBeTruthy());
      await act(async () => {
        mockSpeechRecognitionListeners?.onError?.({
          code: 'language_unavailable',
          message: 'The requested offline speech language is not installed.',
        });
      });

      expect(await screen.findByText('לא הצלחנו לזהות את הדיבור. נסה שוב.')).toBeTruthy();
      expect(screen.queryByText('שפת הדיבור במצב לא מקוון אינה מוכנה')).toBeNull();
      expect(screen.queryByText('פתיחת הגדרות דיבור')).toBeNull();
      expect(speechRecognition.requestModelDownload).not.toHaveBeenCalled();
      expect(speechRecognition.openSpeechSettings).not.toHaveBeenCalled();
    });
  });

  it('guides Russian users to install an offline speech model while keeping manual review available', async () => {
    const previousLanguage = require('../../../i18n').default.language;
    await act(async () => {
      await require('../../../i18n').default.changeLanguage('ru');
    });
    (speechRecognition.checkRecognitionSupport as jest.Mock).mockResolvedValue({
      available: false,
      onDevice: true,
      languageStatus: 'downloadable',
      reason: 'language_unavailable',
    });

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Начать говорить')).toBeTruthy());

    fireEvent.changeText(screen.getByLabelText('Поле текста речи'), '200 г рис');
    await act(async () => {
      fireEvent.press(screen.getByText('Начать говорить'));
    });

    expect(await screen.findByText('Нужен офлайн-пакет русского языка')).toBeTruthy();
    expect(screen.getByText('Проверить текст')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Установить язык'));
    });
    expect(speechRecognition.requestModelDownload).toHaveBeenCalledWith({ languageTag: 'ru-RU' });

    await act(async () => {
      await require('../../../i18n').default.changeLanguage(previousLanguage);
    });
  });

  it.each([
    ['ru', 'Поле текста речи'],
    ['he', 'שדה תמלול דיבור'],
  ])('uses the localized speech transcript accessibility label in %s', async (language, label) => {
    await withLanguage(language, async () => {
      const { screen } = renderScreen();

      await waitFor(() => expect(screen.getByLabelText(label)).toBeTruthy());
      expect(screen.queryByLabelText('Speech transcript field')).toBeNull();
    });
  });

  it('localizes generic speech recognition errors instead of showing native English fallback text', async () => {
    const previousLanguage = require('../../../i18n').default.language;
    await act(async () => {
      await require('../../../i18n').default.changeLanguage('ru');
    });

    const { screen } = renderScreen();

    await waitFor(() => expect(screen.getByText('Начать говорить')).toBeTruthy());
    await act(async () => {
      mockSpeechRecognitionListeners?.onError?.({
        code: 'unknown',
        message: 'Speech recognition failed.',
      });
    });

    expect(await screen.findByText('Не удалось распознать речь. Попробуйте еще раз.')).toBeTruthy();
    expect(screen.queryByText('Speech recognition failed.')).toBeNull();

    await act(async () => {
      await require('../../../i18n').default.changeLanguage(previousLanguage);
    });
  });
});
