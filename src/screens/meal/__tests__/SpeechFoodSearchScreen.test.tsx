import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { PermissionsAndroid, Platform } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { SpeechFoodSearchScreen } from '../SpeechFoodSearchScreen';
import { addMealsToDay } from '../../../services/dayMeals';
import { remember } from '../../../services/localFoodIndex';
import { resolveFoodSpeechItems } from '../../../services/foodSpeechSearch';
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
  });

  it('disables confirmation while any recognized item is unmatched', async () => {
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([
      {
        parsed: {
          rawText: '100 g mystery',
          query: 'mystery',
          grams: 100,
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

  it('logs all matched speech items after review confirmation', async () => {
    (resolveFoodSpeechItems as jest.Mock).mockResolvedValue([
      {
        parsed: {
          rawText: '200 g rice',
          query: 'rice',
          grams: 200,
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
