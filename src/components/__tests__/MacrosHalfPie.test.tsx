import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../theme';
import { MacrosHalfPie } from '../MacrosHalfPie';

describe('MacrosHalfPie', () => {
  it('renders three macro rows with consumed and target grams and shares one press handler', () => {
    const onPress = jest.fn();

    const screen = render(
      <ThemeProvider>
        <MacrosHalfPie
          proteinGrams={64}
          fatGrams={22}
          carbsGrams={88}
          proteinTargetGrams={150}
          fatTargetGrams={70}
          carbsTargetGrams={200}
          onPress={onPress}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText('Macros')).toBeTruthy();
    expect(screen.getByText('Protein')).toBeTruthy();
    expect(screen.getByText('Fat')).toBeTruthy();
    expect(screen.getByText('Carbs')).toBeTruthy();
    expect(screen.getByText('64g / 150g')).toBeTruthy();
    expect(screen.getByText('22g / 70g')).toBeTruthy();
    expect(screen.getByText('88g / 200g')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Protein, 64g of 150g'));
    fireEvent.press(screen.getByLabelText('Fat, 22g of 70g'));
    fireEvent.press(screen.getByLabelText('Carbs, 88g of 200g'));

    expect(onPress).toHaveBeenCalledTimes(3);
  });
});
