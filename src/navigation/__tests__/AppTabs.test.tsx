import React from 'react';
import { act, render } from '@testing-library/react-native';
import { AppTabs } from '../AppTabs';
import { getWalkthroughDestinationTab } from '../AppTabs';

jest.mock('../../components/BottomTabBar', () => ({
  BottomTabBar: () => null,
}));

jest.mock('@react-navigation/bottom-tabs', () => {
  const React = require('react');
  const capturedScreens: unknown[] = [];
  let capturedNavigatorProps: unknown;

  return {
    createBottomTabNavigator: () => ({
      Navigator: (props: { children: React.ReactNode }) => {
        const { children, ...navigatorProps } = props;
        capturedScreens.length = 0;
        capturedNavigatorProps = navigatorProps;
        return <>{children}</>;
      },
      Screen: (props: unknown) => {
        capturedScreens.push(props);
        return null;
      },
    }),
    __getCapturedScreens: () => capturedScreens,
    __getCapturedNavigatorProps: () => capturedNavigatorProps,
  };
});

jest.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('../../theme', () => ({
  useTheme: () => ({
    colors: {
      background: '#101820',
    },
  }),
}));

jest.mock('../DashboardStack', () => ({
  DashboardStack: () => null,
}));

jest.mock('../StatsStack', () => ({
  StatsStack: () => null,
}));

jest.mock('../AddMealStack', () => ({
  AddMealStack: () => null,
}));

jest.mock('../ConnectionsStack', () => ({
  ConnectionsStack: () => null,
}));

jest.mock('../MoreStack', () => ({
  MoreStack: () => null,
}));

function getCapturedScreens() {
  return (
    require('@react-navigation/bottom-tabs') as {
      __getCapturedScreens: () => {
        name: string;
        navigationKey?: string;
        listeners?: {
          blur?: () => void;
        };
      }[];
    }
  ).__getCapturedScreens();
}

function getCapturedNavigatorProps() {
  return (
    require('@react-navigation/bottom-tabs') as {
      __getCapturedNavigatorProps: () => {
        screenOptions?: {
          animation?: string;
          sceneStyle?: {
            backgroundColor?: string;
          };
          transitionSpec?: {
            animation?: string;
            config?: {
              duration?: number;
            };
          };
        };
      };
    }
  ).__getCapturedNavigatorProps();
}

describe('AppTabs', () => {
  it('maps walkthrough steps to their destination tabs', () => {
    expect(getWalkthroughDestinationTab(1)).toBeNull();
    expect(getWalkthroughDestinationTab(2)).toBe('Add');
    expect(getWalkthroughDestinationTab(3)).toBe('More');
    expect(getWalkthroughDestinationTab(5)).toBe('More');
  });

  it('keeps tab screen trees mounted after blur to avoid tab-change blinking', () => {
    render(<AppTabs />);

    const initialMoreScreen = getCapturedScreens().find((screen) => screen.name === 'More');
    expect(initialMoreScreen?.navigationKey).toBeUndefined();

    act(() => {
      initialMoreScreen?.listeners?.blur?.();
    });

    const updatedMoreScreen = getCapturedScreens().find((screen) => screen.name === 'More');
    expect(updatedMoreScreen?.navigationKey).toBeUndefined();
  });

  it('disables tab transition animation to avoid blinking during tab changes', () => {
    render(<AppTabs />);

    const navigatorProps = getCapturedNavigatorProps();

    expect(navigatorProps.screenOptions).toEqual(
      expect.objectContaining({
        headerShown: false,
        animation: 'none',
        sceneStyle: { backgroundColor: '#101820' },
      }),
    );
  });
});
