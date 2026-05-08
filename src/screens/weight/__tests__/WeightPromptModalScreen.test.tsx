import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { useAuthStore } from '../../../store/authStore';
import { addWeightEntry } from '../../../services/weights';
import { WeightPromptModalScreen } from '../WeightPromptModalScreen';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');

  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('../../../services/weights', () => ({
  addWeightEntry: jest.fn(),
}));

const mockAddWeightEntry = addWeightEntry as jest.Mock;

function seedAuthStore() {
  act(() => {
    useAuthStore.setState({
      user: { uid: 'uid-1' } as never,
      currentProfile: {
        sex: 'male',
        age: 32,
        weightKg: 82,
        startingWeightKg: 82,
        desiredWeightKg: 78,
        heightCm: 180,
        goalDirection: 'lose',
        paceKgPerWeek: 0.25,
        activityLevel: 'moderate',
        lastWeighInAt: '2026-04-01',
        goals: {
          calories: 2200,
          proteinGrams: 160,
          fatGrams: 70,
          carbsGrams: 220,
          waterMl: 2900,
        },
        updatedAt: '2026-04-01',
      },
    });
  });
}

function renderScreen() {
  const navigation = {
    goBack: jest.fn(),
  };

  const screen = render(
    <ThemeProvider>
      <WeightPromptModalScreen
        navigation={navigation as never}
        route={
          {
            key: 'WeightPromptModal',
            name: 'WeightPromptModal',
            params: undefined,
          } as never
        }
      />
    </ThemeProvider>,
  );

  return { navigation, screen };
}

describe('WeightPromptModalScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAddWeightEntry.mockResolvedValue({
      date: '2026-04-23',
      weightKg: 81.5,
      source: 'manual',
      createdAt: 'created',
    });
    seedAuthStore();
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().reset();
    });
  });

  it('saves a manual kg weigh-in and closes the modal', async () => {
    const { navigation, screen } = renderScreen();

    fireEvent.changeText(screen.getByLabelText('Weight value'), '81.5');
    fireEvent.press(screen.getByLabelText('Save weigh-in'));

    await waitFor(() => {
      expect(mockAddWeightEntry).toHaveBeenCalledWith('uid-1', {
        weightKg: 81.5,
      });
    });
    expect(useAuthStore.getState().currentProfile?.weightKg).toBe(81.5);
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
