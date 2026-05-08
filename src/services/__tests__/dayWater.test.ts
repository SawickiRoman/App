import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import { addWaterToDay } from '../dayWater';
import { getCachedDay, setCachedDay } from '../offlineCache';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  setDoc: jest.fn(),
  increment: jest.fn((value) => ({ __op: 'increment', value })),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const mockDoc = Firestore.doc as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockDoc.mockReturnValue({ path: 'users/uid-1/days/2026-04-17' });
});

describe('dayWater', () => {
  it('increments water on the day doc and creates the doc if missing', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const normalizedAmountMl = await addWaterToDay('uid-1', '2026-04-17', 250);

    expect(normalizedAmountMl).toBe(250);
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/days/2026-04-17' },
      {
        date: '2026-04-17',
        water_ml: { __op: 'increment', value: 250 },
        updatedAt: 'TIMESTAMP',
      },
      { merge: true },
    );
  });

  it('rounds fractional input to a whole milliliter write', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const normalizedAmountMl = await addWaterToDay('uid-1', '2026-04-17', 118.3);

    expect(normalizedAmountMl).toBe(118);
  });

  it('refreshes the offline day cache after a successful water write', async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);
    await setCachedDay('uid-1', '2026-04-17', {
      date: '2026-04-17',
      totals: {
        calories: 600,
        proteinGrams: 35,
        fatGrams: 18,
        carbsGrams: 70,
      },
      meals: [],
      water_ml: 500,
    });

    await addWaterToDay('uid-1', '2026-04-17', 250);

    await expect(getCachedDay('uid-1', '2026-04-17')).resolves.toEqual({
      date: '2026-04-17',
      totals: {
        calories: 600,
        proteinGrams: 35,
        fatGrams: 18,
        carbsGrams: 70,
      },
      meals: [],
      water_ml: 750,
    });
  });
});
