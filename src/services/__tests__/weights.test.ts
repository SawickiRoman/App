import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import {
  addWeightEntry,
  getLatestWeight,
  getWeightHistory,
  refreshLatestWeightCache,
  subscribeWeightHistory,
} from '../weights';

const mockAsyncStorageState = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockAsyncStorageState.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockAsyncStorageState.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockAsyncStorageState.delete(key);
    }),
  },
}));

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  documentId: jest.fn(() => '__name__'),
  endAt: jest.fn((value) => ({ op: 'endAt', value })),
  getDocs: jest.fn(),
  limit: jest.fn((value) => ({ op: 'limit', value })),
  onSnapshot: jest.fn(),
  orderBy: jest.fn((field, direction) => ({ op: 'orderBy', field, direction })),
  query: jest.fn((...parts) => ({ parts })),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
  setDoc: jest.fn(),
  startAt: jest.fn((value) => ({ op: 'startAt', value })),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const asyncStorageMock = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockCollection = Firestore.collection as jest.Mock;
const mockDoc = Firestore.doc as jest.Mock;
const mockGetDocs = Firestore.getDocs as jest.Mock;
const mockOnSnapshot = Firestore.onSnapshot as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockAsyncStorageState.clear();
  mockCollection.mockReturnValue({ path: 'users/uid-1/weights' });
  mockDoc.mockImplementation((_db, ...path: string[]) => ({ path: path.join('/') }));
  mockGetDocs.mockResolvedValue({ docs: [] });
  mockOnSnapshot.mockReturnValue(jest.fn());
  mockSetDoc.mockResolvedValue(undefined);
});

describe('weights', () => {
  it('saves one local weight entry per day without writing to Firestore', async () => {
    const entry = await addWeightEntry('uid-1', {
      dateKey: '2026-04-20',
      weightKg: 82.34,
      source: 'manual',
    });

    expect(entry).toEqual(
      expect.objectContaining({
        date: '2026-04-20',
        weightKg: 82.3,
        source: 'manual',
      }),
    );
    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(asyncStorageMock.setItem).toHaveBeenCalledWith(
      'gofit:weights:uid-1:latest',
      expect.stringContaining('"weightKg":82.3'),
    );
    await expect(AsyncStorage.getItem('gofit:weights:uid-1:local-history')).resolves.toContain(
      '"date":"2026-04-20"',
    );
  });

  it('replaces an existing local entry for the same date', async () => {
    await addWeightEntry('uid-1', {
      dateKey: '2026-04-20',
      weightKg: 82.34,
      source: 'manual',
    });
    await addWeightEntry('uid-1', {
      dateKey: '2026-04-20',
      weightKg: 81.96,
      source: 'manual',
    });

    await expect(getWeightHistory('uid-1', '2026-04-01', '2026-04-30')).resolves.toEqual([
      expect.objectContaining({
        date: '2026-04-20',
        weightKg: 82,
      }),
    ]);
    expect(mockGetDocs).not.toHaveBeenCalled();
  });

  it('keeps the newest dated local entry as latest when backfilling older dates', async () => {
    await addWeightEntry('uid-1', {
      dateKey: '2026-04-20',
      weightKg: 82.34,
      source: 'manual',
    });
    await addWeightEntry('uid-1', {
      dateKey: '2026-04-18',
      weightKg: 83.12,
      source: 'manual',
    });

    await expect(getLatestWeight('uid-1')).resolves.toEqual(
      expect.objectContaining({
        date: '2026-04-20',
        weightKg: 82.3,
      }),
    );
  });

  it('refreshes the latest weight from local history and caches it', async () => {
    await AsyncStorage.setItem(
      'gofit:weights:uid-1:local-history',
      JSON.stringify([
        {
          date: '2026-04-20',
          weightKg: 81.8,
          source: 'manual',
          createdAt: 'created',
        },
      ]),
    );

    await expect(refreshLatestWeightCache('uid-1')).resolves.toEqual({
      date: '2026-04-20',
      weightKg: 81.8,
      source: 'manual',
      createdAt: 'created',
    });

    expect(asyncStorageMock.setItem).toHaveBeenCalledWith(
      'gofit:weights:uid-1:latest',
      JSON.stringify({
        date: '2026-04-20',
        weightKg: 81.8,
        source: 'manual',
        createdAt: 'created',
      }),
    );
    expect(mockGetDocs).not.toHaveBeenCalled();
  });

  it('returns cached latest weight without refreshing from Firestore', async () => {
    mockAsyncStorageState.set(
      'gofit:weights:uid-1:latest',
      JSON.stringify({
        date: '2026-04-13',
        weightKg: 83,
        source: 'manual',
        createdAt: 'cached',
      }),
    );

    await expect(getLatestWeight('uid-1')).resolves.toEqual({
      date: '2026-04-13',
      weightKg: 83,
      source: 'manual',
      createdAt: 'cached',
    });

    expect(mockGetDocs).not.toHaveBeenCalled();
  });

  it('emits cached history without opening a Firestore subscription', async () => {
    mockAsyncStorageState.set(
      'gofit:weights:uid-1:2026-04-01:2026-04-30',
      JSON.stringify([
        {
          date: '2026-04-01',
          weightKg: 84,
          source: 'manual',
          createdAt: 'cached',
        },
      ]),
    );
    const onChange = jest.fn();

    const stop = subscribeWeightHistory('uid-1', '2026-04-01', '2026-04-30', onChange);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onChange).toHaveBeenCalledWith([
      {
        date: '2026-04-01',
        weightKg: 84,
        source: 'manual',
        createdAt: 'cached',
      },
    ]);

    stop();
    expect(mockOnSnapshot).not.toHaveBeenCalled();
  });

  it('does not fetch Firestore when local snapshot cache is empty', async () => {
    mockAsyncStorageState.set('gofit:weights:uid-1:2026-04-01:2026-04-28', JSON.stringify([]));

    const result = await getWeightHistory('uid-1', '2026-04-01', '2026-04-28');

    expect(result).toEqual([]);
    expect(mockGetDocs).not.toHaveBeenCalled();
  });
});
