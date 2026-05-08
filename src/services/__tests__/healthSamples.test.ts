import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import { getCachedHealthSample, saveHealthSample, subscribeToHealthSample } from '../healthSamples';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  onSnapshot: jest.fn(),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
  setDoc: jest.fn(),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const mockDoc = Firestore.doc as jest.Mock;
const mockOnSnapshot = Firestore.onSnapshot as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockDoc.mockImplementation((_db, ...path: string[]) => ({ path: path.join('/') }));
  mockSetDoc.mockResolvedValue(undefined);
  mockOnSnapshot.mockReturnValue(jest.fn());
});

describe('healthSamples', () => {
  it('saves one normalized Health Connect sample to Firestore and local cache', async () => {
    const sample = {
      date: '2026-05-07',
      steps: 4210,
      activeKcal: 320,
      sleepMinutes: 450,
      weightKg: 82.1,
      source: 'health_connect' as const,
      syncedAt: '2026-05-07T20:00:00.000Z',
    };

    await expect(saveHealthSample('uid-1', sample)).resolves.toEqual(sample);

    expect(mockDoc).toHaveBeenCalledWith({}, 'users', 'uid-1', 'healthSamples', '2026-05-07');
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/healthSamples/2026-05-07' },
      {
        ...sample,
        updatedAt: 'TIMESTAMP',
      },
      { merge: true },
    );
    await expect(getCachedHealthSample('uid-1', '2026-05-07')).resolves.toEqual(sample);
  });

  it('normalizes invalid cached health values back to null-safe numbers', async () => {
    await AsyncStorage.setItem(
      'gofit:healthSamples:uid-1:2026-05-07',
      JSON.stringify({
        date: '2026-05-07',
        steps: -5,
        activeKcal: Number.NaN,
        sleepMinutes: 'oops',
        weightKg: 82.26,
        source: 'bad',
        syncedAt: 123,
      }),
    );

    await expect(getCachedHealthSample('uid-1', '2026-05-07')).resolves.toEqual({
      date: '2026-05-07',
      steps: 0,
      activeKcal: 0,
      sleepMinutes: 0,
      weightKg: 82.3,
      source: 'health_connect',
      syncedAt: '2026-05-07',
    });
  });

  it('emits cached health data before the live Firestore snapshot hydrates', async () => {
    await saveHealthSample('uid-1', {
      date: '2026-05-07',
      steps: 1000,
      activeKcal: 80,
      sleepMinutes: 400,
      weightKg: null,
      source: 'health_connect',
      syncedAt: '2026-05-07T08:00:00.000Z',
    });
    const onChange = jest.fn();

    subscribeToHealthSample('uid-1', '2026-05-07', onChange);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onChange).toHaveBeenCalledWith({
      date: '2026-05-07',
      steps: 1000,
      activeKcal: 80,
      sleepMinutes: 400,
      weightKg: null,
      source: 'health_connect',
      syncedAt: '2026-05-07T08:00:00.000Z',
    });
  });
});
