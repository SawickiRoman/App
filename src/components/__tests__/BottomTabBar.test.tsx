import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider, colors } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { BottomTabBar } from '../BottomTabBar';
import { useProductWalkthroughStore } from '../../features/productWalkthrough/productWalkthroughStore';

const descriptors = {
  dashboard: { options: { tabBarLabel: 'Today' } },
  stats: { options: { tabBarLabel: 'Stats' } },
  add: { options: { tabBarLabel: 'Add' } },
  dailyMenu: { options: { tabBarLabel: 'Daily Menu' } },
  more: { options: { tabBarLabel: 'More' } },
} as never;

const navigation = {
  emit: jest.fn(() => ({ defaultPrevented: false })),
  navigate: jest.fn(),
} as never;

function bottomTabBarElement(index = 0) {
  return (
    <ThemeProvider>
      <BottomTabBar
        descriptors={descriptors}
        navigation={navigation}
        insets={{ bottom: 0, left: 0, right: 0, top: 0 }}
        state={{
          index,
          key: 'tab-root',
          routeNames: ['Dashboard', 'Stats', 'Add', 'DailyMenu', 'More'],
          routes: [
            { key: 'dashboard', name: 'Dashboard' },
            { key: 'stats', name: 'Stats' },
            { key: 'add', name: 'Add' },
            { key: 'dailyMenu', name: 'DailyMenu' },
            { key: 'more', name: 'More' },
          ],
          stale: false,
          type: 'tab',
          history: [],
          preloadedRouteKeys: [],
        }}
      />
    </ThemeProvider>
  );
}

function renderBottomTabBar(index = 0) {
  act(() => {
    useAuthStore.setState({
      settings: {
        theme: 'light',
        language: 'en',
        weekStart: 'sunday',
        updatedAt: '2026-04-19T12:00:00.000Z',
      },
      isHydrating: false,
    });
  });

  return render(bottomTabBarElement(index));
}

describe('BottomTabBar', () => {
  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
      useProductWalkthroughStore.getState().reset();
    });
  });

  it('uses the screen background color so no separator line appears above the bar', () => {
    const screen = renderBottomTabBar();
    const tree = screen.toJSON();

    expect(tree).not.toBeNull();
    expect(StyleSheet.flatten(tree!.props.style)).toMatchObject({
      backgroundColor: colors.light.background,
    });
  });

  it('registers the redesigned walkthrough targets on the bottom tabs', () => {
    const screen = renderBottomTabBar();

    expect(screen.getByTestId('walkthrough-target-tab-stats')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-target-tab-add')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-target-tab-daily-menu')).toBeTruthy();
    expect(screen.queryByTestId('walkthrough-target-tab-more')).toBeNull();
  });

  it('positions the add walkthrough target around the complete raised button', () => {
    const screen = renderBottomTabBar();
    const targetStyle = StyleSheet.flatten(screen.getByTestId('walkthrough-target-tab-add').props.style);

    expect(targetStyle).toMatchObject({
      marginTop: -36,
      width: 56,
      height: 56,
    });
  });

  it('keeps tab measurement blocked until the destination tab is focused and laid out', () => {
    act(() => useProductWalkthroughStore.getState().goToStep(2));
    const screen = renderBottomTabBar(0);

    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(true);
    useProductWalkthroughStore.getState().registerTarget(
      'tab-stats',
      'stats-owner',
      1,
      useProductWalkthroughStore.getState().measurementGeneration,
      { x: 10, y: 20, width: 50, height: 50 },
    );
    expect(useProductWalkthroughStore.getState().targets['tab-stats']).toBeUndefined();

    screen.rerender(bottomTabBarElement(1));
    fireEvent(screen.getByTestId('walkthrough-target-tab-stats'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 50, height: 50 } },
    });

    expect(useProductWalkthroughStore.getState().isPreparingStep).toBe(false);
    const generation = useProductWalkthroughStore.getState().measurementGeneration;
    useProductWalkthroughStore.getState().registerTarget(
      'tab-stats',
      'stats-owner',
      1,
      generation,
      { x: 10, y: 20, width: 50, height: 50 },
    );
    expect(useProductWalkthroughStore.getState().targets['tab-stats']).toMatchObject({
      ownerId: 'stats-owner',
      generation,
    });
  });
});
