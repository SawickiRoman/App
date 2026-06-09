import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ProductWalkthroughOverlay } from '../ProductWalkthroughOverlay';
import { useProductWalkthroughStore } from '../productWalkthroughStore';

function renderOverlay() {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, bottom: 34, left: 0, right: 0 },
      }}
    >
      <ThemeProvider>
        <ProductWalkthroughOverlay />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('ProductWalkthroughOverlay', () => {
  beforeEach(() => {
    useProductWalkthroughStore.getState().reset();
  });

  it('stays hidden until the active target is measured', () => {
    useProductWalkthroughStore.setState({
      userId: 'user-1',
      hasLoaded: true,
      isComplete: false,
      activeStep: 1,
      targets: {},
    });

    const screen = renderOverlay();

    expect(screen.queryByText('Log Your Meals')).toBeNull();
  });

  it('renders localized controls and advances to the next step', () => {
    useProductWalkthroughStore.setState({
      userId: 'user-1',
      hasLoaded: true,
      isComplete: false,
      activeStep: 1,
      targets: {
        'dashboard-add': { x: 120, y: 700, width: 56, height: 56 },
      },
    });

    const screen = renderOverlay();

    expect(screen.getByText('Log Your Meals')).toBeTruthy();
    expect(screen.getByText('1 of 5')).toBeTruthy();

    fireEvent.press(screen.getByText('Next'));

    expect(useProductWalkthroughStore.getState().activeStep).toBe(2);
  });

  it('uses Done on the final step and dismisses after completion', async () => {
    useProductWalkthroughStore.setState({
      userId: 'user-1',
      hasLoaded: true,
      isComplete: false,
      activeStep: 5,
      targets: {
        'more-appearance': { x: 16, y: 300, width: 320, height: 52 },
      },
    });

    const screen = renderOverlay();

    await act(async () => {
      fireEvent.press(screen.getByText('Done'));
    });

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();
  });
});
