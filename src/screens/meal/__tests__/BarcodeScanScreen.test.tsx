import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { BarcodeScanScreen } from '../BarcodeScanScreen';
import { getByBarcode } from '../../../services/openFoodFacts';

const mockUseCameraPermissions = jest.fn();

jest.mock('expo-camera', () => ({
  __esModule: true,
  CameraView: ({
    onBarcodeScanned,
  }: {
    onBarcodeScanned?: (result: { data?: string }) => void;
  }) => {
    const React = require('react');
    const { Pressable, Text } = require('react-native');

    return (
      <Pressable onPress={() => onBarcodeScanned?.({ data: '4005900999991' })}>
        <Text>Mock Camera</Text>
      </Pressable>
    );
  },
  useCameraPermissions: () => mockUseCameraPermissions(),
}));

jest.mock('../../../services/openFoodFacts', () => ({
  getByBarcode: jest.fn(),
}));

describe('BarcodeScanScreen', () => {
  beforeEach(() => {
    mockUseCameraPermissions.mockReturnValue([{ granted: true }, jest.fn()]);
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('cancels a non-food dialog without navigation, then confirms manual nutrition logging', async () => {
    const navigation = {
      replace: jest.fn(),
    };

    (getByBarcode as jest.Mock).mockResolvedValue({
      id: '4005900999991',
      name: 'Shampoo',
      brand: 'Care',
      imageUrl: null,
      nutritionPer100g: {
        calories: 10,
        proteinGrams: 0,
        fatGrams: 0,
        carbsGrams: 1,
      },
      isSelectable: true,
      classification: 'non_food',
      nonFoodReason: 'cosmetic',
    });

    const screen = render(
      <ThemeProvider>
        <BarcodeScanScreen
          navigation={navigation as never}
          route={{ key: 'BarcodeScan', name: 'BarcodeScan', params: { mealType: 'snack' } }}
        />
      </ThemeProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByText('Mock Camera'));
    });

    expect(screen.getByText('Not a food product')).toBeTruthy();
    expect(screen.getByText('This looks like a cosmetic or personal-care product.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(navigation.replace).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(screen.getByText('Mock Camera'));
    });
    fireEvent.press(screen.getByRole('button', { name: 'Log as custom food' }));

    expect(navigation.replace).toHaveBeenCalledWith('FoodDetail', {
      mealType: 'snack',
      productId: '4005900999991',
      initialFood: {
        id: '4005900999991',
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
    });
  });
});
