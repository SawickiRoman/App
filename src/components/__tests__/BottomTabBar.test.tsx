import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { ThemeProvider, colors } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { BottomTabBar } from '../BottomTabBar';

function renderBottomTabBar() {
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

  return render(
    <ThemeProvider>
      <BottomTabBar
        descriptors={
          {
            dashboard: { options: { tabBarLabel: 'Today' } },
            add: { options: { tabBarLabel: 'Add' } },
            more: { options: { tabBarLabel: 'More' } },
          } as never
        }
        navigation={
          {
            emit: jest.fn(() => ({ defaultPrevented: false })),
            navigate: jest.fn(),
          } as never
        }
        insets={{ bottom: 0, left: 0, right: 0, top: 0 }}
        state={{
          index: 0,
          key: 'tab-root',
          routeNames: ['Dashboard', 'Add', 'More'],
          routes: [
            { key: 'dashboard', name: 'Dashboard' },
            { key: 'add', name: 'Add' },
            { key: 'more', name: 'More' },
          ],
          stale: false,
          type: 'tab',
          history: [],
          preloadedRouteKeys: [],
        }}
      />
    </ThemeProvider>,
  );
}

describe('BottomTabBar', () => {
  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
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

  it('registers the center add button as the first walkthrough target', () => {
    const screen = renderBottomTabBar();

    expect(screen.getByTestId('walkthrough-target-dashboard-add')).toBeTruthy();
  });
});
