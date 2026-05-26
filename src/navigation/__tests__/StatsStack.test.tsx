import React from 'react';
import { render } from '@testing-library/react-native';
import { StatsStack } from '../StatsStack';

jest.mock('@react-navigation/native-stack', () => {
  const React = require('react');
  let capturedNavigatorProps: unknown;

  return {
    createNativeStackNavigator: () => ({
      Navigator: (props: { children: React.ReactNode }) => {
        const { children, ...navigatorProps } = props;
        capturedNavigatorProps = navigatorProps;
        return <>{children}</>;
      },
      Screen: () => null,
    }),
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
      textPrimary: '#F8FAFC',
    },
  }),
}));

jest.mock('../../screens/stats/StatsHomeScreen', () => ({
  StatsHomeScreen: () => null,
}));

jest.mock('../../screens/stats/WeightHistoryScreen', () => ({
  WeightHistoryScreen: () => null,
}));

jest.mock('../../screens/stats/CaloriesHistoryScreen', () => ({
  CaloriesHistoryScreen: () => null,
}));

function getCapturedNavigatorProps() {
  return (
    require('@react-navigation/native-stack') as {
      __getCapturedNavigatorProps: () => {
        screenOptions?: {
          contentStyle?: {
            backgroundColor?: string;
          };
        };
      };
    }
  ).__getCapturedNavigatorProps();
}

describe('StatsStack', () => {
  it('uses the themed background for stack content during swipe transitions', () => {
    render(<StatsStack />);

    expect(getCapturedNavigatorProps().screenOptions?.contentStyle).toEqual({
      backgroundColor: '#101820',
    });
  });
});
