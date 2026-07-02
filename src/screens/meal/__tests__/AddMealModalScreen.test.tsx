import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { ThemeProvider } from '../../../theme';
import { AddMealModalScreen } from '../AddMealModalScreen';
import { useProductWalkthroughStore } from '../../../features/productWalkthrough/productWalkthroughStore';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: jest.fn(() => true),
}));

jest.mock('@expo/vector-icons', () => {
  const Ionicons = () => null;
  Ionicons.glyphMap = {};

  return { Ionicons };
});

describe('AddMealModalScreen', () => {
  afterEach(() => {
    act(() => useProductWalkthroughStore.getState().reset());
  });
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
    expect(
      StyleSheet.flatten(screen.getByTestId('walkthrough-target-add-method-speech').props.style),
    ).toMatchObject({ width: '100%' });
  });

  it.each([
    [4, 300],
    [5, 520],
  ] as const)('scrolls content step %s into view before preparing it', (step, targetY) => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    act(() => useProductWalkthroughStore.getState().goToStep(step));

    const screen = render(
      <ThemeProvider>
        <AddMealModalScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />
      </ThemeProvider>,
    );
    const scrollView = screen.UNSAFE_getByType(ScrollView);
    fireEvent(scrollView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
    fireEvent(scrollView, 'contentSizeChange', 390, 900);

    fireEvent(screen.getByTestId('walkthrough-add-source-section'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 100, width: 350, height: 600 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-add-methods'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 200, width: 350, height: 400 } },
    });
    if (step === 5) {
      fireEvent(screen.getByTestId('walkthrough-target-add-method-speech'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 220, width: 160, height: 180 } },
      });
    }

    const finalY = Math.min(targetY, 300);
    expect(scrollTo).toHaveBeenCalledWith({ y: finalY, animated: true });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(true);

    fireEvent.scroll(scrollView, {
      nativeEvent: { contentOffset: { x: 0, y: finalY } },
    });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);

    fireEvent(scrollView, 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: 0, y: finalY },
        contentSize: { width: 390, height: 900 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });

    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);
  });

  it('prepares the next content step immediately when its target clamps to the current maximum', () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    const screen = render(
      <ThemeProvider>
        <AddMealModalScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />
      </ThemeProvider>,
    );
    const scrollView = screen.UNSAFE_getByType(ScrollView);

    fireEvent(scrollView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
    fireEvent(scrollView, 'contentSizeChange', 390, 900);
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 300 },
        contentSize: { width: 390, height: 900 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });

    act(() => useProductWalkthroughStore.getState().goToStep(5));
    fireEvent(screen.getByTestId('walkthrough-add-source-section'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 100, width: 350, height: 600 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-add-methods'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 200, width: 350, height: 400 } },
    });
    fireEvent(screen.getByTestId('walkthrough-target-add-method-speech'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 220, width: 350, height: 180 } },
    });

    expect(scrollTo).toHaveBeenCalledWith({ y: 300, animated: true });
    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);
  });

  it('uses the selected meal type when opening an add option', () => {
    const navigation = {
      navigate: jest.fn(),
    };

    const screen = render(
      <ThemeProvider>
        <AddMealModalScreen navigation={navigation as never} route={{} as never} />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByText('Snack'));
    fireEvent.press(screen.getByText('Premade Dish'));

    expect(navigation.navigate).toHaveBeenCalledWith('PremadeList', {
      mealType: 'snack',
    });
  });
});
