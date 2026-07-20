import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { ResultsPreviewScreen } from '../ResultsPreviewScreen';
import { useAuthStore } from '../../../store/authStore';
import { initialDraft, useOnboardingStore } from '../../../store/onboardingStore';

const mockSaveOnboardingProfile = jest.fn();

jest.mock('../../../services/profile', () => ({
  saveOnboardingProfile: (...args: unknown[]) => mockSaveOnboardingProfile(...args),
}));

const savedCurrentProfile = {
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
  goals: { calories: 2100, proteinGrams: 160, fatGrams: 70, carbsGrams: 200, waterMl: 2800 },
  computedGoals: {
    calories: 2100,
    proteinGrams: 160,
    fatGrams: 70,
    carbsGrams: 200,
    waterMl: 2800,
  },
  goalOverrides: { calories: null, proteinGrams: null, fatGrams: null, carbsGrams: null },
  updatedAt: '2026-04-16T08:00:00.000Z',
};

describe('ResultsPreviewScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSaveOnboardingProfile.mockResolvedValue(savedCurrentProfile);
    useAuthStore.setState({
      user: { uid: 'user-1', email: 'alex@example.com' } as never,
      profile: {
        uid: 'user-1',
        email: 'alex@example.com',
        nickname: 'alex',
        createdAt: '2026-04-16T08:00:00.000Z',
        onboardingComplete: false,
      },
      currentProfile: null,
      settings: null,
      isHydrating: false,
    });
    useOnboardingStore.setState({
      draft: {
        ...initialDraft,
        sex: 'male',
        age: '30',
        weight: '82',
        heightCm: '180',
        goalDirection: 'maintain',
        pace: '0',
        activityLevel: 'moderate',
      },
      hasHydrated: true,
    });
  });

  afterEach(() => {
    useAuthStore.getState().reset();
    useOnboardingStore.getState().reset();
  });

  it('commits completion and clears the onboarding draft before the root navigator switches to DashboardHome', async () => {
    const navigation = { goBack: jest.fn() };
    const screen = render(
      <ThemeProvider>
        <ResultsPreviewScreen navigation={navigation as never} route={{} as never} />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText('Finish Onboarding'));

    await waitFor(() => {
      expect(mockSaveOnboardingProfile).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          age: 30,
          weightKg: 82,
          heightCm: 180,
          goalDirection: 'maintain',
        }),
      );
    });
    expect(useAuthStore.getState().profile?.onboardingComplete).toBe(true);
    expect(useAuthStore.getState().currentProfile).toEqual(savedCurrentProfile);
    expect(useOnboardingStore.getState().draft).toEqual(initialDraft);
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});
