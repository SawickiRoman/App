import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import { subscribeToDayDoc } from '../dashboard';
import { setCachedDay } from '../offlineCache';
import type { UserDayDoc } from '../../types/firestore';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  documentId: jest.fn(() => '__name__'),
  endAt: jest.fn((value) => ({ op: 'endAt', value })),
  getDoc: jest.fn(),
  onSnapshot: jest.fn(),
  orderBy: jest.fn((field) => ({ op: 'orderBy', field })),
  query: jest.fn((...parts) => ({ parts })),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
  setDoc: jest.fn(),
  startAt: jest.fn((value) => ({ op: 'startAt', value })),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const mockDoc = Firestore.doc as jest.Mock;
const mockOnSnapshot = Firestore.onSnapshot as jest.Mock;

function flushPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

const cachedDay: UserDayDoc = {
  date: '2026-04-23',
  totals: {
    calories: 620,
    proteinGrams: 42,
    fatGrams: 18,
    carbsGrams: 72,
  },
  meals: [
    {
      id: 'meal-1',
      name: 'Cached meal',
      mealType: 'breakfast',
      calories: 620,
      proteinGrams: 42,
      fatGrams: 18,
      carbsGrams: 72,
      grams: 300,
      createdAt: '2026-04-23T06:30:00.000Z',
      source: 'premade',
      productId: 'dish-1',
    },
  ],
  water_ml: 750,
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockDoc.mockReturnValue({ path: 'users/uid-1/days/2026-04-23' });
  mockOnSnapshot.mockReturnValue(jest.fn());
});

describe('dashboard day subscriptions', () => {
  it('emits the typed offline day cache before the live snapshot hydrates', async () => {
    await setCachedDay('uid-1', '2026-04-23', cachedDay);
    const onChange = jest.fn();

    subscribeToDayDoc('uid-1', '2026-04-23', onChange);
    await flushPromises();

    expect(onChange).toHaveBeenNthCalledWith(1, {
      status: 'loading',
      data: {
        date: '2026-04-23',
        totals: {
          calories: 0,
          proteinGrams: 0,
          fatGrams: 0,
          carbsGrams: 0,
        },
        meals: [],
        water_ml: 0,
      },
    });
    expect(onChange).toHaveBeenNthCalledWith(2, {
      status: 'ready',
      data: cachedDay,
    });
  });
});
