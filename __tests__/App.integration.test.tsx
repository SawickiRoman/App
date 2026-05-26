import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { View } from 'react-native';
import type { User, UserInfo } from 'firebase/auth';
import AsyncStorageMock from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import type { UserProfile } from '../src/services/auth';
import type { CurrentProfilePayload } from '../src/services/profile';
import type { OpenFoodFactsFood } from '../src/services/openFoodFacts';
import type {
  UserDayDoc,
  UserMealEntry,
  UserProfileCurrentDoc,
  UserSettingsDoc,
} from '../src/types/firestore';

const MockView = View;
const mockAsyncStorage = AsyncStorageMock;

jest.mock('react-native/Libraries/Modal/Modal', () => {
  const React = require('react');

  return {
    __esModule: true,
    default: ({ children, visible }: { children: React.ReactNode; visible: boolean }) =>
      visible ? <>{children}</> : null,
  };
});

function createMockUser(
  params: {
    uid?: string;
    email?: string;
    emailVerified?: boolean;
  } = {},
): User {
  const provider = { providerId: 'password' } as UserInfo;

  return {
    uid: params.uid ?? 'user-1',
    email: params.email ?? 'alex@example.com',
    emailVerified: params.emailVerified ?? true,
    providerData: [provider],
    reload: jest.fn().mockResolvedValue(undefined),
  } as unknown as User;
}

function mockCreateEmptyDayDoc(dateKey = '2026-04-16'): UserDayDoc {
  return {
    date: dateKey,
    totals: {
      calories: 0,
      proteinGrams: 0,
      fatGrams: 0,
      carbsGrams: 0,
    },
    meals: [],
    water_ml: 0,
  };
}

function createDefaultSettings(): UserSettingsDoc {
  return {
    theme: 'system',
    language: 'en',
    weekStart: 'sunday',
    updatedAt: '2026-04-16T08:00:00.000Z',
  };
}

function createCurrentProfile(
  overrides: Partial<UserProfileCurrentDoc> = {},
): UserProfileCurrentDoc {
  return {
    sex: 'male',
    age: 30,
    weightKg: 82,
    startingWeightKg: 82,
    desiredWeightKg: 82,
    heightCm: 180,
    goalDirection: 'maintain',
    paceKgPerWeek: 0,
    activityLevel: 'moderate',
    lastWeighInAt: '2026-04-16T08:00:00.000Z',
    goals: {
      calories: 2100,
      proteinGrams: 160,
      fatGrams: 70,
      carbsGrams: 200,
      waterMl: 2800,
    },
    computedGoals: {
      calories: 2100,
      proteinGrams: 160,
      fatGrams: 70,
      carbsGrams: 200,
      waterMl: 2800,
    },
    goalOverrides: {
      calories: null,
      proteinGrams: null,
      fatGrams: null,
      carbsGrams: null,
    },
    weather: {
      tempC: 22,
      isHot: false,
      adjustedWaterMl: 2800,
      updatedAt: '2026-04-16T08:00:00.000Z',
    },
    updatedAt: '2026-04-16T08:00:00.000Z',
    ...overrides,
  };
}

function createCurrentProfileFromPayload(payload: CurrentProfilePayload): UserProfileCurrentDoc {
  return createCurrentProfile({
    sex: payload.sex,
    age: payload.age,
    weightKg: payload.weightKg,
    startingWeightKg: payload.weightKg,
    desiredWeightKg: payload.weightKg,
    heightCm: payload.heightCm,
    goalDirection: payload.goalDirection,
    paceKgPerWeek: payload.paceKgPerWeek,
    activityLevel: payload.activityLevel,
    goals: payload.goals,
    computedGoals: payload.goals,
  });
}

const mockAuthRuntime: {
  authUser: User | null;
  refreshedUser: User | null;
  resolvedSessionUser: User | null;
  accountProfile: UserProfile | null;
  currentProfile: UserProfileCurrentDoc | null;
  settings: UserSettingsDoc;
  authChangeCallback: ((user: User | null) => void) | null;
} = {
  authUser: null,
  refreshedUser: null,
  resolvedSessionUser: null,
  accountProfile: null,
  currentProfile: null,
  settings: createDefaultSettings(),
  authChangeCallback: null,
};

const mockDashboardRuntime: {
  dayDoc: UserDayDoc;
  daySubscriber: ((state: { status: 'ready'; data: UserDayDoc }) => void) | null;
  weekSubscriber: ((days: { date: string; calories: number }[]) => void) | null;
} = {
  dayDoc: mockCreateEmptyDayDoc(),
  daySubscriber: null,
  weekSubscriber: null,
};

const mockFoodRuntime: {
  searchResults: OpenFoodFactsFood[];
} = {
  searchResults: [],
};

function emitDayUpdate(): void {
  mockDashboardRuntime.daySubscriber?.({
    status: 'ready',
    data: mockDashboardRuntime.dayDoc,
  });

  mockDashboardRuntime.weekSubscriber?.([
    {
      date: mockDashboardRuntime.dayDoc.date,
      calories: mockDashboardRuntime.dayDoc.totals.calories,
    },
  ]);
}

const mockSignUpEmail = jest.fn(async (email: string) =>
  createMockUser({ uid: 'user-1', email, emailVerified: false }),
);
const mockSendVerification = jest.fn(async () => undefined);
const mockRefreshCurrentUser = jest.fn(async () => mockAuthRuntime.refreshedUser);
const mockCreateUserProfile = jest.fn(async (uid: string, email: string, nickname: string) => {
  mockAuthRuntime.accountProfile = {
    uid,
    email,
    nickname,
    createdAt: '2026-04-16T08:00:00.000Z',
    onboardingComplete: false,
  };
});
const mockOnAuthChange = jest.fn((callback: (user: User | null) => void) => {
  mockAuthRuntime.authChangeCallback = callback;
  callback(mockAuthRuntime.authUser);

  return () => {
    if (mockAuthRuntime.authChangeCallback === callback) {
      mockAuthRuntime.authChangeCallback = null;
    }
  };
});
const mockGetUserProfileWithCache = jest.fn(async () => mockAuthRuntime.accountProfile);
const mockGetUserProfile = jest.fn(async () => mockAuthRuntime.accountProfile);
const mockRequiresEmailVerification = jest.fn((user: User) => !user.emailVerified);
const mockResolveSessionUserForAccess = jest.fn(
  async (user: User) => mockAuthRuntime.resolvedSessionUser ?? user,
);
const mockSignInEmail = jest.fn(async () => mockAuthRuntime.authUser ?? createMockUser());
const mockSaveOnboardingProfile = jest.fn(async (_uid: string, payload: CurrentProfilePayload) => {
  mockAuthRuntime.currentProfile = createCurrentProfileFromPayload(payload);
  if (mockAuthRuntime.accountProfile) {
    mockAuthRuntime.accountProfile = {
      ...mockAuthRuntime.accountProfile,
      onboardingComplete: true,
    };
  }
});
const mockGetCurrentProfileWithCache = jest.fn(async () => mockAuthRuntime.currentProfile);
const mockGetSettingsWithCache = jest.fn(async () => mockAuthRuntime.settings);
const mockConfigureNotificationsAsync = jest.fn(async () => undefined);
const mockSearchFoods = jest.fn(async () => mockFoodRuntime.searchResults);
const mockGetProduct = jest.fn(
  async (productId: string) =>
    mockFoodRuntime.searchResults.find((food) => food.id === productId) ?? null,
);
const mockAddMealToDay = jest.fn(
  async (input: {
    productId: string;
    name: string;
    brand?: string | null;
    imageUrl?: string | null;
    mealType: UserMealEntry['mealType'];
    grams: number;
    nutritionPer100g: {
      calories: number;
      proteinGrams: number;
      fatGrams: number;
      carbsGrams: number;
    };
  }) => {
    const scale = input.grams / 100;
    const meal: UserMealEntry = {
      id: `${input.productId}-meal-1`,
      productId: input.productId,
      source: 'open_food_facts',
      name: input.name,
      brand: input.brand ?? null,
      imageUrl: input.imageUrl ?? null,
      mealType: input.mealType,
      grams: input.grams,
      calories: Math.round(input.nutritionPer100g.calories * scale),
      proteinGrams: Math.round(input.nutritionPer100g.proteinGrams * scale),
      fatGrams: Math.round(input.nutritionPer100g.fatGrams * scale),
      carbsGrams: Math.round(input.nutritionPer100g.carbsGrams * scale),
      createdAt: '2026-04-16T09:00:00.000Z',
    };

    mockDashboardRuntime.dayDoc = {
      ...mockDashboardRuntime.dayDoc,
      meals: [...mockDashboardRuntime.dayDoc.meals, meal],
      totals: {
        calories: mockDashboardRuntime.dayDoc.totals.calories + meal.calories,
        proteinGrams: mockDashboardRuntime.dayDoc.totals.proteinGrams + meal.proteinGrams,
        fatGrams: mockDashboardRuntime.dayDoc.totals.fatGrams + meal.fatGrams,
        carbsGrams: mockDashboardRuntime.dayDoc.totals.carbsGrams + meal.carbsGrams,
      },
    };
    emitDayUpdate();

    return meal;
  },
);

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => (
    <MockView>{children}</MockView>
  ),
  SafeAreaView: ({ children }: { children: React.ReactNode }) => <MockView>{children}</MockView>,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: {
    Consumer: ({ children }: { children: (value: object) => React.ReactNode }) =>
      children({ top: 0, bottom: 0, left: 0, right: 0 }),
  },
}));

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }],
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

jest.mock('../src/hooks/useGoogleSignIn', () => ({
  isGoogleSignInConfigured: jest.fn(() => false),
  useGoogleSignIn: jest.fn(() => ({
    promptAsync: jest.fn(),
    isLoading: false,
  })),
}));

jest.mock('../src/services/auth', () => ({
  signUpEmail: mockSignUpEmail,
  sendVerification: mockSendVerification,
  refreshCurrentUser: mockRefreshCurrentUser,
  createUserProfile: mockCreateUserProfile,
  onAuthChange: mockOnAuthChange,
  getUserProfileWithCache: mockGetUserProfileWithCache,
  getUserProfile: mockGetUserProfile,
  rememberVerifiedPasswordUserOnDevice: jest.fn(),
  requiresEmailVerification: mockRequiresEmailVerification,
  resolveSessionUserForAccess: mockResolveSessionUserForAccess,
  signInEmail: mockSignInEmail,
  sendPasswordReset: jest.fn(),
  signInGoogle: jest.fn(),
  signOutSession: jest.fn(),
  patchUserProfileCache: jest.fn(),
}));

jest.mock('../src/services/authSecurity', () => ({
  checkLoginAllowed: jest.fn(async () => ({
    allowed: true,
    failCount15m: 0,
    failCount1h: 0,
  })),
  getLoginAttemptMessage: jest.fn(() => null),
  recordLoginFailure: jest.fn(async () => ({
    allowed: true,
    failCount15m: 0,
    failCount1h: 0,
  })),
  recordLoginSuccess: jest.fn(async () => ({
    allowed: true,
    failCount15m: 0,
    failCount1h: 0,
  })),
}));

jest.mock('../src/services/profile', () => ({
  getCurrentProfileWithCache: mockGetCurrentProfileWithCache,
  refreshCurrentProfileCache: jest.fn(),
  saveOnboardingProfile: mockSaveOnboardingProfile,
  updateWeatherAdjustment: jest.fn(async (_uid: string, profile: UserProfileCurrentDoc) => profile),
}));

jest.mock('../src/services/settings', () => ({
  getSettingsWithCache: mockGetSettingsWithCache,
}));

jest.mock('../src/services/sessionSecurity', () => ({
  recordSessionHeartbeat: jest.fn(async () => undefined),
  signOutAllDevices: jest.fn(async () => undefined),
}));

jest.mock('../src/services/healthConnect', () => ({
  disconnectHealthConnect: jest.fn(async () => undefined),
  getHealthConnectPermissionStatus: jest.fn(async () => ({ status: 'notConnected' })),
  requestHealthConnectPermissions: jest.fn(async () => ({ status: 'connected' })),
  syncHealthConnectDay: jest.fn(),
}));

jest.mock('../src/services/healthSamples', () => ({
  subscribeToHealthSample: jest.fn((_uid, _dateKey, onChange) => {
    onChange(null);
    return () => undefined;
  }),
}));

jest.mock('../src/services/healthSync', () => ({
  HEALTH_SYNC_INTERVAL_MS: 60 * 60 * 1000,
  syncHealthConnectIfDue: jest.fn(async () => null),
  syncHealthConnectWindow: jest.fn(async () => []),
}));

jest.mock('../src/services/notifications', () => ({
  configureNotificationsAsync: mockConfigureNotificationsAsync,
}));

jest.mock('../src/services/location', () => ({
  requestCurrentLocation: jest.fn(async () => ({
    granted: false,
    coords: null,
  })),
}));

jest.mock('../src/services/weather', () => ({
  getWeather: jest.fn(),
}));

jest.mock('../src/services/dashboard', () => ({
  getEmptyDayDoc: (dateKey: string) => mockCreateEmptyDayDoc(dateKey),
  ensureTodayDayDoc: jest.fn(async () => undefined),
  subscribeToDayDoc: jest.fn(
    (
      _uid: string,
      dateKey: string,
      onChange: (state: { status: 'ready'; data: UserDayDoc }) => void,
    ) => {
      mockDashboardRuntime.daySubscriber = onChange;
      const dayDoc =
        mockDashboardRuntime.dayDoc.date === dateKey
          ? mockDashboardRuntime.dayDoc
          : mockCreateEmptyDayDoc(dateKey);

      onChange({
        status: 'ready',
        data: dayDoc,
      });

      return () => {
        if (mockDashboardRuntime.daySubscriber === onChange) {
          mockDashboardRuntime.daySubscriber = null;
        }
      };
    },
  ),
  subscribeToWeekDaySummaries: jest.fn(
    (
      _uid: string,
      _startDateKey: string,
      _endDateKey: string,
      onChange: (days: { date: string; calories: number }[]) => void,
    ) => {
      mockDashboardRuntime.weekSubscriber = onChange;
      onChange([
        {
          date: mockDashboardRuntime.dayDoc.date,
          calories: mockDashboardRuntime.dayDoc.totals.calories,
        },
      ]);

      return () => {
        if (mockDashboardRuntime.weekSubscriber === onChange) {
          mockDashboardRuntime.weekSubscriber = null;
        }
      };
    },
  ),
}));

jest.mock('../src/services/dayMeals', () => ({
  addMealToDay: mockAddMealToDay,
}));

jest.mock('../src/services/openFoodFacts', () => ({
  searchFoods: mockSearchFoods,
  getProduct: mockGetProduct,
  getByBarcode: jest.fn(),
}));

jest.mock('../src/services/premadeDishes', () => ({
  calculatePremadeDishTotals: jest.fn(() => ({
    grams: 0,
    calories: 0,
    proteinGrams: 0,
    fatGrams: 0,
    carbsGrams: 0,
  })),
  deletePremadeDish: jest.fn(),
  getPremadeDishesWithCache: jest.fn(async () => []),
  invalidatePremadeDishesCache: jest.fn(),
  refreshPremadeDishesCache: jest.fn(async () => []),
  savePremadeDish: jest.fn(),
}));

function resetMockState(): void {
  mockAuthRuntime.authUser = null;
  mockAuthRuntime.refreshedUser = null;
  mockAuthRuntime.resolvedSessionUser = null;
  mockAuthRuntime.accountProfile = null;
  mockAuthRuntime.currentProfile = null;
  mockAuthRuntime.settings = createDefaultSettings();
  mockAuthRuntime.authChangeCallback = null;
  mockDashboardRuntime.dayDoc = mockCreateEmptyDayDoc();
  mockDashboardRuntime.daySubscriber = null;
  mockDashboardRuntime.weekSubscriber = null;
  mockFoodRuntime.searchResults = [];
}

function renderApp() {
  const AppComponent = require('../App').default as React.ComponentType;
  return render(<AppComponent />);
}

function getAuthStore() {
  return (require('../src/store/authStore') as typeof import('../src/store/authStore'))
    .useAuthStore;
}

function getOnboardingStoreModule() {
  return require('../src/store/onboardingStore') as typeof import('../src/store/onboardingStore');
}

describe('App integration', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    resetMockState();
    await mockAsyncStorage.clear();
    getAuthStore().setState({
      user: null,
      profile: null,
      currentProfile: null,
      settings: null,
      isHydrating: false,
    });
    const { initialDraft, useOnboardingStore } = getOnboardingStoreModule();

    useOnboardingStore.persist.setOptions({
      storage: {
        getItem: async (name) => {
          const value = await mockAsyncStorage.getItem(name);
          return value ? JSON.parse(value) : null;
        },
        setItem: async (name, value) => {
          await mockAsyncStorage.setItem(name, JSON.stringify(value));
        },
        removeItem: async (name) => {
          await mockAsyncStorage.removeItem(name);
        },
      },
    });
    useOnboardingStore.setState({
      draft: initialDraft,
      hasHydrated: true,
    });
  });

  it('routes email sign up into the verification gate', async () => {
    const screen = renderApp();

    fireEvent.press(await screen.findByText('Sign Up'));
    fireEvent.changeText(screen.getByLabelText('Email'), 'alex@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'strong-password');
    fireEvent.press(screen.getByLabelText('Sign Up'));

    expect(await screen.findByText('Verify Your Email')).toBeTruthy();
    expect(mockSignUpEmail).toHaveBeenCalledWith('alex@example.com', 'strong-password');
    expect(mockSendVerification).toHaveBeenCalled();
  });

  it('lets a previously trusted session enter the app when the live auth user looks unverified', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: false,
    });
    mockAuthRuntime.resolvedSessionUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile();

    const screen = renderApp();

    expect(await screen.findByLabelText('Add Meal')).toBeTruthy();
    expect(screen.queryByText('Verify Your Email')).toBeNull();
    expect(mockResolveSessionUserForAccess).toHaveBeenCalled();
  });

  it('still routes an unverified session to the verification gate when no trusted fallback exists', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: false,
    });

    const screen = renderApp();

    expect(await screen.findByText('Verify Your Email')).toBeTruthy();
  });

  it('does not configure reminder notifications before the user sets them up', async () => {
    renderApp();

    await waitFor(() => {
      expect(mockOnAuthChange).toHaveBeenCalled();
    });

    expect(mockConfigureNotificationsAsync).not.toHaveBeenCalled();
  });

  it('routes a verified user without a profile through nickname and onboarding into the app shell', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });

    const screen = renderApp();

    expect(await screen.findByLabelText('Choose a Nickname')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Choose a Nickname'), 'alex');
    fireEvent.press(screen.getByLabelText('Save'));

    expect(await screen.findByText("What's your biological sex?")).toBeTruthy();

    fireEvent.press(screen.getByText('Male'));
    fireEvent.press(screen.getByLabelText('Next'));

    fireEvent.changeText(await screen.findByLabelText('How old are you?'), '30');
    fireEvent.press(screen.getByLabelText('Next'));

    fireEvent.changeText(await screen.findByLabelText("What's your current weight?"), '82');
    fireEvent.press(screen.getByLabelText('Next'));

    fireEvent.changeText(await screen.findByLabelText("What's your height?"), '180');
    fireEvent.press(screen.getByLabelText('Next'));

    fireEvent.press(screen.getByText('Maintain Weight'));
    fireEvent.press(screen.getByLabelText('Next'));
    fireEvent.press(await screen.findByText('Moderately Active'));
    fireEvent.press(screen.getByLabelText('See My Plan'));

    expect(await screen.findByText('Your Daily Targets')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Finish Onboarding'));

    expect(await screen.findByLabelText('Add Meal')).toBeTruthy();
    expect(screen.queryByText('No data yet — log your first meal!')).toBeNull();
  });

  it('logs a searched meal and updates dashboard totals through the live day listener', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile();
    mockFoodRuntime.searchResults = [
      {
        id: 'off-oats',
        name: 'Rolled Oats',
        brand: 'GoFit Pantry',
        imageUrl: null,
        nutritionPer100g: {
          calories: 250,
          proteinGrams: 15,
          fatGrams: 4,
          carbsGrams: 27,
        },
        isSelectable: true,
        classification: 'unknown',
      },
    ];

    const screen = renderApp();

    expect(await screen.findByText('0 / 2100 kcal')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Add Meal'));
    fireEvent.press(await screen.findByText('Search Food'));
    fireEvent.changeText(await screen.findByPlaceholderText('e.g. chicken breast'), 'oats');

    await waitFor(() => {
      expect(mockSearchFoods).toHaveBeenCalledWith('oats', 'en');
    });

    fireEvent.press(await screen.findByText('Rolled Oats'));
    expect(await screen.findByText('Live macro preview')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Add to Log'));

    expect(await screen.findByText('250 / 2100 kcal')).toBeTruthy();
    expect(await screen.findByText('0 / 2800 ml')).toBeTruthy();
  });

  it('opens the add meal flow when the empty dashboard message is pressed', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile();

    const screen = renderApp();
    const emptyMessage = await screen.findByText(
      'Your dashboard is ready. Add your first meal to start filling calories, macros, and water progress.',
    );

    fireEvent.press(emptyMessage);

    expect(await screen.findByText('Pick the meal slot')).toBeTruthy();
    expect(screen.getByText('Search Food')).toBeTruthy();
  });

  it('lets the user complete missing nutrition manually before logging a searched meal', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile();
    mockFoodRuntime.searchResults = [
      {
        id: 'off-missing',
        name: 'Mystery Cereal',
        brand: 'GoFit Pantry',
        imageUrl: null,
        nutritionPer100g: null,
        isSelectable: false,
        classification: 'unknown',
      },
    ];

    const screen = renderApp();

    fireEvent.press(await screen.findByLabelText('Add Meal'));
    fireEvent.press(await screen.findByText('Search Food'));
    fireEvent.changeText(await screen.findByPlaceholderText('e.g. chicken breast'), 'cereal');

    await waitFor(() => {
      expect(mockSearchFoods).toHaveBeenCalledWith('cereal', 'en');
    });

    fireEvent.press(await screen.findByText('Mystery Cereal'));

    expect(
      await screen.findByText(
        "This product is missing one or more required nutrition fields, so GoFit won't let it into the log.",
      ),
    ).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Complete Nutrition Manually'));

    fireEvent.changeText(screen.getByLabelText('Calories per 100 g'), '380');
    fireEvent.changeText(screen.getByLabelText('Protein per 100 g'), '11');
    fireEvent.changeText(screen.getByLabelText('Fat per 100 g'), '6');
    fireEvent.changeText(screen.getByLabelText('Carbs per 100 g'), '72');
    fireEvent.press(screen.getByLabelText('Save Nutrition'));

    expect(await screen.findByText('Live macro preview')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Add to Log'));

    expect(await screen.findByText('380 / 2100 kcal')).toBeTruthy();
    expect(mockAddMealToDay).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: 'off-missing',
        name: 'Mystery Cereal',
        mealType: 'breakfast',
        grams: 100,
        nutritionPer100g: {
          calories: 380,
          proteinGrams: 11,
          fatGrams: 6,
          carbsGrams: 72,
        },
      }),
    );
  });

  it('does not render the weather pill in the dashboard header', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile({
      weather: {
        tempC: 22.6,
        isHot: false,
        locationName: 'Warsaw',
        adjustedWaterMl: 2800,
        updatedAt: new Date().toISOString(),
      },
    });

    const screen = renderApp();

    expect(
      await screen.findByText(
        'Your dashboard is ready. Add your first meal to start filling calories, macros, and water progress.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('No data yet — log your first meal!')).toBeNull();
    expect(screen.queryByTestId('weather-header-pill')).toBeNull();
    expect(screen.queryByText('23°C')).toBeNull();
    expect(screen.queryByText('Warsaw')).toBeNull();
    expect(screen.queryByText('Day Log')).toBeNull();
    expect(screen.queryByText('22°C outside, mild conditions detected.')).toBeNull();
    expect(screen.queryByLabelText('Open Day Report')).toBeNull();
  });

  it('does not show location fallback copy when the weather pill is removed', async () => {
    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile({
      weather: {
        tempC: 22,
        isHot: false,
        adjustedWaterMl: 2800,
        updatedAt: new Date().toISOString(),
      },
    });

    const screen = renderApp();

    expect(
      await screen.findByText(
        'Your dashboard is ready. Add your first meal to start filling calories, macros, and water progress.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('No data yet — log your first meal!')).toBeNull();
    expect(screen.queryByTestId('weather-header-pill')).toBeNull();
    expect(screen.queryByText('22°C')).toBeNull();
    expect(screen.queryByText('Current area')).toBeNull();
    expect(screen.queryByText('Location off')).toBeNull();
    expect(
      screen.queryByText('Location access denied. Using your base water goal for now.'),
    ).toBeNull();
  });

  it('does not show the weather unavailable banner when the weather bonus cannot load', async () => {
    const { requestCurrentLocation } =
      require('../src/services/location') as typeof import('../src/services/location');
    const { getWeather } =
      require('../src/services/weather') as typeof import('../src/services/weather');

    jest.mocked(requestCurrentLocation).mockResolvedValue({
      granted: true,
      coords: {
        latitude: 52.2297,
        longitude: 21.0122,
      },
    });
    jest.mocked(getWeather).mockRejectedValue(new Error('Weather unavailable'));

    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile({
      weather: undefined,
    });

    const screen = renderApp();

    await waitFor(() => {
      expect(getWeather).toHaveBeenCalled();
    });

    expect(screen.queryByTestId('weather-header-pill')).toBeNull();
    expect(screen.queryByText('Weather off')).toBeNull();
    expect(
      screen.queryByText('Weather bonus unavailable right now. Using your saved water goal.'),
    ).toBeNull();
  });

  it('still applies fetched weather even when saving the adjustment fails', async () => {
    const { requestCurrentLocation } =
      require('../src/services/location') as typeof import('../src/services/location');
    const { getWeather } =
      require('../src/services/weather') as typeof import('../src/services/weather');
    const { updateWeatherAdjustment } =
      require('../src/services/profile') as typeof import('../src/services/profile');

    jest.mocked(requestCurrentLocation).mockResolvedValue({
      granted: true,
      coords: {
        latitude: 52.2297,
        longitude: 21.0122,
      },
    });
    jest.mocked(getWeather).mockResolvedValue({
      tempC: 18.4,
      isHot: false,
      locationName: 'Warsaw',
    });
    jest.mocked(updateWeatherAdjustment).mockRejectedValueOnce(new Error('Firestore offline'));

    mockAuthRuntime.authUser = createMockUser({
      uid: 'user-1',
      email: 'alex@example.com',
      emailVerified: true,
    });
    mockAuthRuntime.accountProfile = {
      uid: 'user-1',
      email: 'alex@example.com',
      nickname: 'alex',
      createdAt: '2026-04-16T08:00:00.000Z',
      onboardingComplete: true,
    };
    mockAuthRuntime.currentProfile = createCurrentProfile({
      weather: undefined,
    });

    const screen = renderApp();

    await waitFor(() => {
      expect(updateWeatherAdjustment).toHaveBeenCalled();
    });

    expect(screen.queryByTestId('weather-header-pill')).toBeNull();
    expect(screen.queryByText('18°C')).toBeNull();
    expect(screen.queryByText('Warsaw')).toBeNull();
    expect(screen.queryByText('Weather off')).toBeNull();
  });
});
