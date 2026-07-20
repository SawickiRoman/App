import React from 'react';
import { render } from '@testing-library/react-native';
import { MoreStack } from '../MoreStack';
import { SubscriptionScreen } from '../../screens/more/SubscriptionScreen';

interface CapturedScreen {
  name: string;
  component: unknown;
  options?: unknown;
}

const capturedScreens: CapturedScreen[] = [];

jest.mock('@react-navigation/native-stack', () => {
  const React = require('react');

  return {
    createNativeStackNavigator: () => ({
      Navigator: ({ children }: { children: React.ReactNode }) => <>{children}</>,
      Screen: (props: CapturedScreen) => {
        capturedScreens.push(props);
        return null;
      },
    }),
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

jest.mock('../../screens/more/MoreScreen', () => ({
  MoreScreen: () => null,
}));

jest.mock('../../screens/more/GoalsScreen', () => ({
  GoalsScreen: () => null,
}));

jest.mock('../../screens/more/ManualWeightEntryScreen', () => ({
  ManualWeightEntryScreen: () => null,
}));

jest.mock('../../screens/more/LanguageScreen', () => ({
  LanguageScreen: () => null,
}));

jest.mock('../../screens/more/ReminderSettingsScreen', () => ({
  ReminderSettingsScreen: () => null,
}));

jest.mock('../../screens/more/PremadeManageScreen', () => ({
  PremadeManageScreen: () => null,
}));

jest.mock('../../screens/meal/PremadeEditorScreen', () => ({
  PremadeEditorScreen: () => null,
}));

jest.mock('../../screens/more/TermsScreen', () => ({
  TermsScreen: () => null,
}));

jest.mock('../../screens/connections/ConnectionsListScreen', () => ({
  ConnectionsListScreen: () => null,
}));

jest.mock('../../screens/more/FeedbackScreen', () => ({
  FeedbackScreen: () => null,
}));

jest.mock('../../screens/more/SubscriptionScreen', () => ({
  SubscriptionScreen: () => null,
}));

describe('MoreStack', () => {
  beforeEach(() => {
    capturedScreens.length = 0;
  });

  it('registers the Subscription route in the More stack', () => {
    render(<MoreStack />);

    const subscriptionRoute = capturedScreens.find((screen) => screen.name === 'Subscription');

    expect(subscriptionRoute).toMatchObject({
      component: SubscriptionScreen,
      options: { title: 'subscriptionManagement.title', headerTitle: '' },
    });
  });
});
