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
  it('saves one weight doc per day and patches the current profile', async () => {
    await addWeightEntry('uid-1', {
      dateKey: '2026-04-20',
      weightKg: 82.34,
      source: 'manual',
    });

    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/weights/2026-04-20' },
      {
        weightKg: 82.3,
        source: 'manual',
        createdAt: 'TIMESTAMP',
      },
      { merge: true },
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/profile/current' },
      expect.objectContaining({
        weightKg: 82.3,
        lastWeighInAt: '2026-04-20',
        updatedAt: 'TIMESTAMP',
      }),
      { merge: true },
    );
    expect(asyncStorageMock.setItem).toHaveBeenCalledWith(
      'gofit:weights:uid-1:latest',
      expect.stringContaining('"weightKg":82.3'),
    );
  });

  it('refreshes the latest weight from Firestore and caches it', async () => {
    mockGetDocs.mockResolvedValueOnce({
      docs: [
        {
          id: '2026-04-20',
          data: () => ({
            weightKg: 81.8,
            source: 'manual',
            createdAt: 'created',
          }),
        },
      ],
    });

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
  });

  it('returns cached latest weight immediately and refreshes in the background', async () => {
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

    expect(mockGetDocs).toHaveBeenCalled();
  });

  it('emits cached history before live snapshots and updates the range cache', async () => {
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
    let liveSnapshot: ((snapshot: unknown) => void) | undefined;
    const unsubscribe = jest.fn();
    mockOnSnapshot.mockImplementationOnce((_ref, onNext) => {
      liveSnapshot = onNext;
      return unsubscribe;
    });
    const onChange = jest.fn();

    const stop = subscribeWeightHistory('uid-1', '2026-04-01', '2026-04-30', onChange);
    await Promise.resolve();
    await Promise.resolve();

    expect(onChange).toHaveBeenCalledWith([
      {
        date: '2026-04-01',
        weightKg: 84,
        source: 'manual',
        createdAt: 'cached',
      },
    ]);

    liveSnapshot?.({
      forEach: (visit: (doc: { id: string; data: () => unknown }) => void) => {
        visit({
          id: '2026-04-20',
          data: () => ({
            weightKg: 82.6,
            source: 'manual',
            createdAt: 'live',
          }),
        });
      },
    });

    expect(onChange).toHaveBeenLastCalledWith([
      {
        date: '2026-04-20',
        weightKg: 82.6,
        source: 'manual',
        createdAt: 'live',
      },
    ]);
    expect(asyncStorageMock.setItem).toHaveBeenCalledWith(
      'gofit:weights:uid-1:2026-04-01:2026-04-30',
      JSON.stringify([
        {
          date: '2026-04-20',
          weightKg: 82.6,
          source: 'manual',
          createdAt: 'live',
        },
      ]),
    );

    stop();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('re-fetches from Firestore when snapshot cache is empty', async () => {
    mockAsyncStorageState.set('gofit:weights:uid-1:2026-04-01:2026-04-28', JSON.stringify([]));
    mockGetDocs.mockResolvedValueOnce({
      docs: [
        { id: '2026-04-21', data: () => ({ weightKg: 80, source: 'manual', createdAt: 'ts' }) },
      ],
      forEach(visit: (doc: { id: string; data: () => unknown }) => void) {
        this.docs.forEach(visit);
      },
    });

    const result = await getWeightHistory('uid-1', '2026-04-01', '2026-04-28');

    expect(result).toEqual([
      { date: '2026-04-21', weightKg: 80, source: 'manual', createdAt: 'ts' },
    ]);
    expect(mockGetDocs).toHaveBeenCalled();
  });
});
