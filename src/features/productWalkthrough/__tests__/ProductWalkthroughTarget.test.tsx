import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { View } from 'react-native';
import { ProductWalkthroughHost } from '../ProductWalkthroughHost';
import { ProductWalkthroughTarget } from '../ProductWalkthroughTarget';
import { useProductWalkthroughStore } from '../productWalkthroughStore';

describe('ProductWalkthroughTarget', () => {
  beforeEach(() => {
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    useProductWalkthroughStore.getState().reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('normalizes target window coordinates relative to the walkthrough host', () => {
    const measureInWindow = jest
      .fn()
      .mockImplementationOnce((callback) => callback(10, 20, 390, 800))
      .mockImplementationOnce((callback) => callback(30, 70, 100, 50));
    jest.spyOn(View.prototype, 'measureInWindow').mockImplementation(measureInWindow);
    useProductWalkthroughStore.setState({ activeStep: 2, measurementGeneration: 1 });

    render(
      <ProductWalkthroughHost>
        <ProductWalkthroughTarget targetId="tab-stats">
          <View />
        </ProductWalkthroughTarget>
      </ProductWalkthroughHost>,
    );

    expect(useProductWalkthroughStore.getState().targets['tab-stats']?.layout).toEqual({
      x: 20,
      y: 50,
      width: 100,
      height: 50,
    });
  });

  it('ignores a delayed measurement callback after unmount', () => {
    let delayedCallback: ((x: number, y: number, width: number, height: number) => void) | undefined;
    jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((callback) => {
      delayedCallback = callback;
    });
    useProductWalkthroughStore.setState({ activeStep: 2, measurementGeneration: 1 });

    const screen = render(
      <ProductWalkthroughHost>
        <ProductWalkthroughTarget targetId="tab-stats">
          <View />
        </ProductWalkthroughTarget>
      </ProductWalkthroughHost>,
    );

    screen.unmount();
    act(() => delayedCallback?.(10, 20, 100, 50));

    expect(useProductWalkthroughStore.getState().targets['tab-stats']).toBeUndefined();
  });

  it('ignores an older callback from the same owner and generation', () => {
    const callbacks: Array<(x: number, y: number, width: number, height: number) => void> = [];
    jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((callback) => {
      callbacks.push(callback);
    });
    useProductWalkthroughStore.setState({ activeStep: 2, measurementGeneration: 1 });

    const screen = render(
      <ProductWalkthroughHost>
        <ProductWalkthroughTarget targetId="tab-stats">
          <View />
        </ProductWalkthroughTarget>
      </ProductWalkthroughHost>,
    );

    fireEvent(screen.getByTestId('walkthrough-target-tab-stats'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 50 } },
    });
    expect(callbacks).toHaveLength(2);

    act(() => {
      callbacks[1](0, 0, 390, 800);
      callbacks[2](40, 80, 100, 50);
      callbacks[0](0, 0, 390, 800);
      callbacks[3](10, 20, 100, 50);
    });

    expect(useProductWalkthroughStore.getState().targets['tab-stats']?.layout).toEqual({
      x: 40,
      y: 80,
      width: 100,
      height: 50,
    });
  });
});
