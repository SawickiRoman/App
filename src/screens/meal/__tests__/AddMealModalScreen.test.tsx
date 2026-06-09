import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { AddMealModalScreen } from '../AddMealModalScreen';

describe('AddMealModalScreen', () => {
  it('shows speech as a source beside the other add-meal options', () => {
    const navigation = {
      navigate: jest.fn(),
    };

    const screen = render(
      <ThemeProvider>
        <AddMealModalScreen navigation={navigation as never} route={{} as never} />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByText('Speech Search'));

    expect(screen.getByText('Search Food')).toBeTruthy();
    expect(screen.getByText('Scan Barcode')).toBeTruthy();
    expect(screen.getByText('Premade Dish')).toBeTruthy();
    expect(navigation.navigate).toHaveBeenCalledWith('SpeechFoodSearch', {
      mealType: 'breakfast',
    });
    expect(screen.getByTestId('walkthrough-target-add-methods')).toBeTruthy();
  });
});
