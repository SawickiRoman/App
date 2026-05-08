import React from 'react';
import { Alert } from 'react-native';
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
    jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('warns before logging a non-food barcode and routes log-anyway to manual nutrition', async () => {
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

    expect(Alert.alert).toHaveBeenCalledWith(
      'Not a food product',
      'This looks like a cosmetic or personal-care product.',
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
        expect.objectContaining({ text: 'Log as custom food' }),
      ]),
    );

    const alertActions = (Alert.alert as jest.Mock).mock.calls[0][2] as {
      text?: string;
      onPress?: () => void;
    }[];
    const logAnywayAction = alertActions.find((action) => action.text === 'Log as custom food');

    act(() => {
      logAnywayAction?.onPress?.();
    });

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
