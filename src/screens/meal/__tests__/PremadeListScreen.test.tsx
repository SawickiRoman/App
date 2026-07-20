import React from 'react';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { ThemeProvider } from '../../../theme';
import { PremadeListScreen } from '../PremadeListScreen';
import { deletePremadeDish, getPremadeDishesWithCache } from '../../../services/premadeDishes';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: jest.fn(() => true),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  default: ({ children, visible }: { children: React.ReactNode; visible: boolean }) =>
    visible ? <>{children}</> : null,
}));

jest.mock('../../../services/premadeDishes', () => ({
  deletePremadeDish: jest.fn(),
  getPremadeDishesWithCache: jest.fn(),
}));

jest.mock('../../../services/dayMeals', () => ({
  addPremadeDishMealToDay: jest.fn(),
}));

jest.mock('../../../store/authStore', () => ({
  useAuthStore: (selector: (state: { user: { uid: string } }) => unknown) =>
    selector({ user: { uid: 'uid-1' } }),
}));

const dish = {
  id: 'protein-bowl',
  name: 'Protein bowl',
  ingredients: [],
  totals: { grams: 320, calories: 540, proteinGrams: 44, fatGrams: 18, carbsGrams: 52 },
  createdAt: '2026-07-20T00:00:00.000Z',
  updatedAt: '2026-07-20T00:00:00.000Z',
};

describe('PremadeListScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getPremadeDishesWithCache as jest.Mock).mockResolvedValue([dish]);
    (deletePremadeDish as jest.Mock).mockResolvedValue(undefined);
  });

  function renderScreen() {
    return render(
      <ThemeProvider>
        <PremadeListScreen
          navigation={{ getParent: jest.fn(), navigate: jest.fn(), popToTop: jest.fn() } as never}
          route={{ params: { mealType: 'lunch' } } as never}
        />
      </ThemeProvider>,
    );
  }

  function getConfirmationDialog(screen: ReturnType<typeof render>) {
    const heading = screen.getByRole('header', { name: 'Delete premade dish?' });
    const dialogCard = heading.parent?.parent;
    if (!dialogCard) {
      throw new Error('Expected the AppConfirmDialog card.');
    }
    return within(dialogCard);
  }

  it('cancels premade deletion without removing the dish from the meal picker', async () => {
    const screen = renderScreen();
    await screen.findByText('Protein bowl');

    fireEvent.press(screen.getByText('Delete'));
    expect(screen.getByText('Delete premade dish?')).toBeTruthy();
    fireEvent.press(getConfirmationDialog(screen).getByRole('button', { name: 'Cancel' }));

    expect(deletePremadeDish).not.toHaveBeenCalled();
  });

  it('confirms deletion only for the selected premade dish', async () => {
    const screen = renderScreen();
    await screen.findByText('Protein bowl');

    fireEvent.press(screen.getByText('Delete'));
    await act(async () => {
      fireEvent.press(getConfirmationDialog(screen).getByText('Delete'));
    });

    await waitFor(() => expect(deletePremadeDish).toHaveBeenCalledWith('uid-1', 'protein-bowl'));
    expect(screen.queryByText('Protein bowl')).toBeNull();
  });
});
