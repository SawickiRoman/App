import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ProductWalkthroughOverlay } from '../ProductWalkthroughOverlay';
import { useProductWalkthroughStore } from '../productWalkthroughStore';
import { StyleSheet } from 'react-native';
import { Rect } from 'react-native-svg';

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

    expect(screen.queryByText("Today's Overview")).toBeNull();
  });

  it('renders localized controls and advances to the next step', () => {
    useProductWalkthroughStore.setState({
      userId: 'user-1',
      hasLoaded: true,
      isComplete: false,
      activeStep: 1,
      measurementGeneration: 1,
      targets: {
        'dashboard-overview': {
          ownerId: 'dashboard',
          ownerEpoch: 1,
          generation: 1,
          layout: { x: 16, y: 100, width: 358, height: 80 },
        },
      },
    });

    const screen = renderOverlay();

    expect(screen.getByText("Today's Overview")).toBeTruthy();
    expect(screen.getByText('1 of 9')).toBeTruthy();

    fireEvent.press(screen.getByText('Next'));

    expect(useProductWalkthroughStore.getState().activeStep).toBe(2);
  });

  it('uses Done on the final step and dismisses after completion', async () => {
    useProductWalkthroughStore.setState({
      userId: 'user-1',
      hasLoaded: true,
      isComplete: false,
      activeStep: 9,
      measurementGeneration: 2,
      targets: {
        'more-premade': {
          ownerId: 'premade',
          ownerEpoch: 1,
          generation: 2,
          layout: { x: 16, y: 300, width: 358, height: 72 },
        },
      },
    });

    const screen = renderOverlay();

    await act(async () => {
      fireEvent.press(screen.getByText('Done'));
    });

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();
  });

  it('stays hidden when a registration belongs to an older measurement generation', () => {
    useProductWalkthroughStore.setState({
      activeStep: 2,
      measurementGeneration: 3,
      targets: {
        'tab-stats': {
          ownerId: 'stale-tab',
          ownerEpoch: 1,
          generation: 2,
          layout: { x: 80, y: 760, width: 52, height: 52 },
        },
      },
    });

    const screen = renderOverlay();

    expect(screen.queryByTestId('product-walkthrough-overlay')).toBeNull();
  });

  it('hides the bootstrap dashboard rectangle until step one is freshly prepared and measured', () => {
    useProductWalkthroughStore.setState({
      userId: 'user-1',
      hasLoaded: true,
      activeStep: 1,
      isPreparingStep: true,
      measurementGeneration: 1,
      targets: {
        'dashboard-overview': {
          ownerId: 'bootstrap',
          ownerEpoch: 1,
          generation: 0,
          layout: { x: 16, y: 100, width: 358, height: 80 },
        },
      },
    });

    const screen = renderOverlay();

    expect(screen.queryByTestId('product-walkthrough-overlay')).toBeNull();
  });

  it('positions a More tooltip above without overlapping its prepared target', () => {
    useProductWalkthroughStore.setState({
      activeStep: 8,
      measurementGeneration: 4,
      targets: {
        'more-reminders': {
          ownerId: 'reminders',
          ownerEpoch: 1,
          generation: 4,
          layout: { x: 16, y: 300, width: 358, height: 72 },
        },
      },
    });

    const screen = renderOverlay();
    const tooltip = StyleSheet.flatten(screen.getByTestId('product-walkthrough-tooltip').props.style);

    expect(tooltip.top + 220).toBeLessThanOrEqual(300);
  });

  it('positions an Add tooltip below a target near the top without overlapping the spotlight', () => {
    useProductWalkthroughStore.setState({
      activeStep: 5,
      measurementGeneration: 5,
      targets: {
        'add-method-speech': {
          ownerId: 'speech',
          ownerEpoch: 1,
          generation: 5,
          layout: { x: 16, y: 90, width: 358, height: 72 },
        },
      },
    });

    const screen = renderOverlay();
    const tooltip = StyleSheet.flatten(screen.getByTestId('product-walkthrough-tooltip').props.style);

    expect(tooltip.top).toBeGreaterThanOrEqual(90 + 72 + 8);
    expect(tooltip.top + 220).toBeLessThanOrEqual(844 - 34);
  });

  it('uses larger spotlight padding around the center add button', () => {
    useProductWalkthroughStore.setState({
      activeStep: 3,
      measurementGeneration: 5,
      targets: {
        'tab-add': {
          ownerId: 'add',
          ownerEpoch: 1,
          generation: 5,
          layout: { x: 167, y: 740, width: 56, height: 56 },
        },
      },
    });

    const screen = renderOverlay();
    const spotlight = screen.UNSAFE_getAllByType(Rect)[1];

    expect(spotlight.props).toMatchObject({
      x: 151,
      y: 724,
      width: 88,
      height: 88,
    });
  });

  it('positions a More tooltip above a target near the bottom without overlapping the spotlight', () => {
    useProductWalkthroughStore.setState({
      activeStep: 9,
      measurementGeneration: 6,
      targets: {
        'more-premade': {
          ownerId: 'premade',
          ownerEpoch: 1,
          generation: 6,
          layout: { x: 16, y: 700, width: 358, height: 72 },
        },
      },
    });

    const screen = renderOverlay();
    const tooltip = StyleSheet.flatten(screen.getByTestId('product-walkthrough-tooltip').props.style);

    expect(tooltip.top).toBeGreaterThanOrEqual(47);
    expect(tooltip.top + 220).toBeLessThanOrEqual(700 - 8);
  });

  it('does not choose above when neither side has enough room', () => {
    useProductWalkthroughStore.setState({
      activeStep: 4,
      measurementGeneration: 7,
      targets: {
        'add-methods': {
          ownerId: 'methods',
          ownerEpoch: 1,
          generation: 7,
          layout: { x: 16, y: 250, width: 358, height: 900 },
        },
      },
    });

    const screen = renderOverlay();
    const tooltip = StyleSheet.flatten(screen.getByTestId('product-walkthrough-tooltip').props.style);

    expect(tooltip.top).toBeGreaterThan(250);
  });
});
