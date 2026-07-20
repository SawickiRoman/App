import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { useAuthStore } from '../../../store/authStore';
import { GoalsScreen } from '../GoalsScreen';
import { updateCurrentProfileGoals } from '../../../services/profile';
import type { UserProfileCurrentDoc } from '../../../types/firestore';

const mockModal = jest.fn(
  ({ children, visible }: { children: React.ReactNode; visible: boolean }) =>
    visible ? <>{children}</> : null,
);

jest.mock('../../../services/profile', () => ({
  updateCurrentProfileGoals: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});

jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  default: (props: { children: React.ReactNode; visible: boolean }) => mockModal(props),
}));

function createDeferred() {
  let resolve!: (value: UserProfileCurrentDoc) => void;
  const promise = new Promise<UserProfileCurrentDoc>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

const profile = {
  sex: 'male',
  age: 30,
  weightKg: 80,
  desiredWeightKg: 75,
  heightCm: 180,
  goalDirection: 'lose',
  paceKgPerWeek: 0.5,
  activityLevel: 'moderate',
  goals: { calories: 2200, proteinGrams: 150, fatGrams: 70, carbsGrams: 230, waterMl: 2800 },
  computedGoals: {
    calories: 2200,
    proteinGrams: 150,
    fatGrams: 70,
    carbsGrams: 230,
    waterMl: 2800,
  },
  goalOverrides: { calories: null, proteinGrams: null, fatGrams: null, carbsGrams: null },
  lastWeighInAt: '2026-07-01T08:00:00.000Z',
  updatedAt: '2026-07-01T08:00:00.000Z',
} satisfies UserProfileCurrentDoc;

describe('GoalsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModal.mockClear();
    (updateCurrentProfileGoals as jest.Mock).mockResolvedValue(profile);
    act(() => {
      useAuthStore.setState({ currentProfile: profile, user: { uid: 'uid-1' } as never });
    });
  });

  afterEach(() => {
    act(() => useAuthStore.getState().reset());
  });

  it('hides Save until a normalized goal value changes', () => {
    const screen = render(
      <ThemeProvider>
        <GoalsScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />
      </ThemeProvider>,
    );

    expect(screen.queryByText('Save')).toBeNull();

    fireEvent.changeText(screen.getByLabelText('Current weight (kg)'), '80.0');
    expect(screen.queryByText('Save')).toBeNull();

    fireEvent.changeText(screen.getByLabelText('Current weight (kg)'), '81');
    expect(screen.getByText('Save')).toBeTruthy();
  });

  it('tracks direction and override changes, then resets Save after a successful save', async () => {
    (updateCurrentProfileGoals as jest.Mock).mockResolvedValueOnce({
      ...profile,
      goalDirection: 'maintain',
      paceKgPerWeek: 0,
    });
    const screen = render(
      <ThemeProvider>
        <GoalsScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Maintain Weight' }));
    expect(screen.getByText('Save')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateCurrentProfileGoals).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Save')).toBeNull();

    fireEvent.changeText(screen.getByLabelText('Calories target'), '2400');
    expect(screen.getByText('Save')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Use computed targets' }));
    expect(screen.queryByText('Save')).toBeNull();
  });

  it('cancels recalculating targets without saving', async () => {
    const screen = render(
      <ThemeProvider>
        <GoalsScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />
      </ThemeProvider>,
    );

    fireEvent.changeText(screen.getByLabelText('Current weight (kg)'), '81');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Recalculate your targets?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(updateCurrentProfileGoals).not.toHaveBeenCalled();
  });

  it('recalculates once while the confirmation action is pending', async () => {
    const pending = createDeferred();
    (updateCurrentProfileGoals as jest.Mock).mockReturnValueOnce(pending.promise);
    const screen = render(
      <ThemeProvider>
        <GoalsScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />
      </ThemeProvider>,
    );

    fireEvent.changeText(screen.getByLabelText('Current weight (kg)'), '81');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const recalculate = screen.getByRole('button', { name: 'Recalculate' });
    fireEvent.press(recalculate);
    fireEvent.press(recalculate);
    expect(updateCurrentProfileGoals).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ ...profile, weightKg: 81 });
      await pending.promise;
    });
    await waitFor(() => expect(screen.queryByText('Save')).toBeNull());
  });
});
