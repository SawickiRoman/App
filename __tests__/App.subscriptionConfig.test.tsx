import React from 'react';
import { render } from '@testing-library/react-native';
import { View } from 'react-native';

const MockView = View;
const mockLoadProductWalkthrough = jest.fn(async () => undefined);
const mockAuthState = {
  settings: null,
  user: null,
  profile: null,
};

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: { subscriptionGateEnabled: false },
    },
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => (
    <MockView>{children}</MockView>
  ),
}));

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('../src/theme', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  useTheme: () => ({ scheme: 'light' }),
}));

jest.mock('../src/components/AppErrorBoundary', () => ({
  AppErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../src/features/productWalkthrough/ProductWalkthroughHost', () => ({
  ProductWalkthroughHost: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../src/features/productWalkthrough/ProductWalkthroughOverlay', () => ({
  ProductWalkthroughOverlay: () => <MockView testID="product-walkthrough-overlay" />,
}));

jest.mock('../src/features/productWalkthrough/productWalkthroughStore', () => ({
  useProductWalkthroughStore: <T,>(
    selector: (state: { loadForUser: typeof mockLoadProductWalkthrough }) => T,
  ) => selector({ loadForUser: mockLoadProductWalkthrough }),
}));

jest.mock('../src/navigation/RootNavigator', () => ({
  RootNavigator: ({ subscriptionGateEnabled }: { subscriptionGateEnabled?: boolean }) => (
    <MockView testID={`root-navigator-subscription-${String(subscriptionGateEnabled)}`} />
  ),
}));

jest.mock('../src/store/authStore', () => ({
  useAuthStore: <T,>(selector: (state: typeof mockAuthState) => T) => selector(mockAuthState),
}));

jest.mock('../src/hooks/useHealthConnectAutoSync', () => ({
  useHealthConnectAutoSync: jest.fn(),
}));

jest.mock('../src/services/notificationDiagnostics', () => ({
  registerNotificationDiagnostics: jest.fn(() => undefined),
}));

jest.mock('../src/services/glitchtip', () => ({
  initializeGlitchTip: jest.fn(),
  syncGlitchTipUser: jest.fn(),
}));

jest.mock('../src/i18n', () => ({
  __esModule: true,
  default: { changeLanguage: jest.fn(async () => undefined) },
}));

jest.mock('../src/subscriptions', () => ({
  SubscriptionProvider: ({ children }: { children: React.ReactNode }) => children,
  createRevenueCatSubscriptionGateway: jest.fn(() => ({})),
  getRevenueCatApiKey: jest.fn(() => undefined),
  isSubscriptionGateEnabled: (extra?: { subscriptionGateEnabled?: unknown } | null) =>
    extra?.subscriptionGateEnabled !== false,
  useSubscription: () => ({
    status: 'unavailable',
    developmentBypassActive: false,
  }),
}));

describe('App subscription configuration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses the disabled subscription gate config for navigation and walkthrough access', () => {
    const App = require('../App').default as React.ComponentType;
    const screen = render(<App />);

    expect(screen.getByTestId('root-navigator-subscription-false')).toBeTruthy();
    expect(screen.getByTestId('product-walkthrough-overlay')).toBeTruthy();
  });
});
