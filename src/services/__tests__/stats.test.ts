import * as Firestore from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getActiveCalorieSeries,
  getCalorieDayHistory,
  getCalorieSeries,
  getStatsDateRange,
  getWeightSeries,
  type StatsPeriod,
} from '../stats';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  documentId: jest.fn(() => '__name__'),
  endAt: jest.fn((value) => ({ op: 'endAt', value })),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  orderBy: jest.fn((field, direction) => ({ op: 'orderBy', field, direction })),
  query: jest.fn((...parts) => ({ parts })),
  startAt: jest.fn((value) => ({ op: 'startAt', value })),
}));

jest.mock('../firebase', () => ({
  db: {},
}));

const mockCollection = Firestore.collection as jest.Mock;
const mockDoc = Firestore.doc as jest.Mock;
const mockGetDoc = Firestore.getDoc as jest.Mock;
const mockGetDocs = Firestore.getDocs as jest.Mock;
const mockQuery = Firestore.query as jest.Mock;
const mockStartAt = Firestore.startAt as jest.Mock;
const mockEndAt = Firestore.endAt as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockCollection.mockImplementation((_db, ...path: string[]) => ({ path: path.join('/') }));
  mockDoc.mockImplementation((_db, ...path: string[]) => ({ path: path.join('/') }));
  mockGetDoc.mockResolvedValue({ exists: () => false });
  mockGetDocs.mockResolvedValue({ docs: [] });
});

describe('stats service', () => {
  it('loads local-only weight points in chronological order', async () => {
    await AsyncStorage.setItem(
      'gofit:weights:uid-1:local-history',
      JSON.stringify([
        { date: '2026-04-22', weightKg: 81.04, source: 'manual', createdAt: 'later' },
        { date: '2026-04-20', weightKg: 82.26, source: 'manual', createdAt: 'earlier' },
      ]),
    );

    await expect(getWeightSeries('uid-1', '2026-04-20', '2026-04-23')).resolves.toEqual([
      { date: '2026-04-20', value: 82.3 },
      { date: '2026-04-22', value: 81 },
    ]);

    expect(mockCollection).not.toHaveBeenCalledWith({}, 'users', 'uid-1', 'weights');
    expect(mockStartAt).not.toHaveBeenCalledWith('2026-04-20');
    expect(mockEndAt).not.toHaveBeenCalledWith('2026-04-23');
  });

  it('loads all local weight points without range bounds for the all period', async () => {
    await AsyncStorage.setItem(
      'gofit:weights:uid-1:local-history',
      JSON.stringify([{ date: '2026-04-20', weightKg: 82.26, source: 'manual', createdAt: 'ts' }]),
    );

    await expect(getWeightSeries('uid-1', null, '2026-04-23')).resolves.toEqual([
      { date: '2026-04-20', value: 82.3 },
    ]);

    expect(mockQuery).not.toHaveBeenCalledWith(
      { path: 'users/uid-1/weights' },
      { op: 'orderBy', field: '__name__', direction: undefined },
    );
    expect(mockStartAt).not.toHaveBeenCalled();
    expect(mockEndAt).not.toHaveBeenCalled();
  });

  it('falls back to the current profile weight when there are no dated weight entries', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        weightKg: 80.24,
        lastWeighInAt: '2026-04-22T18:30:00.000Z',
      }),
    });

    await expect(getWeightSeries('uid-1', '2026-04-17', '2026-04-23')).resolves.toEqual([
      { date: '2026-04-22', value: 80.2 },
    ]);

    expect(mockDoc).toHaveBeenCalledWith({}, 'users', 'uid-1', 'profile', 'current');
  });

  it('uses the current profile weight for a bounded period when the last weigh-in is older than the period', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        weightKg: 80.24,
        lastWeighInAt: '2026-03-10',
      }),
    });

    await expect(getWeightSeries('uid-1', '2026-04-17', '2026-04-23')).resolves.toEqual([
      { date: '2026-04-23', value: 80.2 },
    ]);
  });

  it('returns cached weight points when Firestore is unavailable', async () => {
    await AsyncStorage.setItem(
      'gofit:weights:uid-1:2026-04-20:2026-04-23',
      JSON.stringify([
        { date: '2026-04-20', weightKg: 82.1, source: 'manual', createdAt: 'cached-1' },
        { date: '2026-04-22', weightKg: 81.6, source: 'manual', createdAt: 'cached-2' },
      ]),
    );
    await expect(getWeightSeries('uid-1', '2026-04-20', '2026-04-23')).resolves.toEqual([
      { date: '2026-04-20', value: 82.1 },
      { date: '2026-04-22', value: 81.6 },
    ]);
  });

  it('loads calorie totals from day docs and zero-fills missing dates in a range', async () => {
    mockGetDocs.mockResolvedValueOnce({
      forEach: (visit: (doc: { id: string; data: () => unknown }) => void) => {
        visit({
          id: '2026-04-20',
          data: () => ({ totals: { calories: 1801.8 } }),
        });
        visit({
          id: '2026-04-22',
          data: () => ({ totals: { calories: 1999.2 } }),
        });
      },
    });

    await expect(getCalorieSeries('uid-1', '2026-04-20', '2026-04-23')).resolves.toEqual([
      { date: '2026-04-20', value: 1802 },
      { date: '2026-04-21', value: 0 },
      { date: '2026-04-22', value: 1999 },
      { date: '2026-04-23', value: 0 },
    ]);

    expect(mockCollection).toHaveBeenCalledWith({}, 'users', 'uid-1', 'days');
  });

  it('loads logged calorie days with their meals in newest-first order', async () => {
    mockGetDocs.mockResolvedValueOnce({
      forEach: (visit: (doc: { id: string; data: () => unknown }) => void) => {
        visit({
          id: '2026-04-20',
          data: () => ({
            totals: { calories: 1802 },
            meals: [{ id: 'meal-1', name: 'Oats', calories: 402 }],
          }),
        });
        visit({
          id: '2026-04-21',
          data: () => ({
            totals: { calories: 0 },
            meals: [],
          }),
        });
        visit({
          id: '2026-04-22',
          data: () => ({
            totals: { calories: 1999 },
            meals: [{ id: 'meal-2', name: 'Chicken bowl', calories: 699 }],
          }),
        });
      },
    });

    await expect(getCalorieDayHistory('uid-1', '2026-04-20', '2026-04-23')).resolves.toEqual([
      {
        date: '2026-04-22',
        calories: 1999,
        meals: [{ id: 'meal-2', name: 'Chicken bowl', calories: 699 }],
      },
      {
        date: '2026-04-20',
        calories: 1802,
        meals: [{ id: 'meal-1', name: 'Oats', calories: 402 }],
      },
    ]);
  });

  it('loads active calorie totals from health samples and zero-fills missing dates in a range', async () => {
    mockGetDocs.mockResolvedValueOnce({
      forEach: (visit: (doc: { id: string; data: () => unknown }) => void) => {
        visit({
          id: '2026-04-20',
          data: () => ({ activeKcal: 301.6 }),
        });
        visit({
          id: '2026-04-22',
          data: () => ({ activeKcal: 799.2 }),
        });
      },
    });

    await expect(getActiveCalorieSeries('uid-1', '2026-04-20', '2026-04-23')).resolves.toEqual([
      { date: '2026-04-20', value: 302 },
      { date: '2026-04-21', value: 0 },
      { date: '2026-04-22', value: 799 },
      { date: '2026-04-23', value: 0 },
    ]);

    expect(mockCollection).toHaveBeenCalledWith({}, 'users', 'uid-1', 'healthSamples');
  });

  it.each<[StatsPeriod, string | null]>([
    ['7d', '2026-04-17'],
    ['30d', '2026-03-25'],
    ['90d', '2026-01-24'],
    ['1y', '2025-04-24'],
    ['all', null],
  ])('builds the %s period ending on the selected date', (period, expectedFromDate) => {
    expect(getStatsDateRange(period, new Date('2026-04-23T12:00:00'))).toEqual({
      fromDate: expectedFromDate,
      toDate: '2026-04-23',
    });
  });

  it('does not fetch cloud weights when local cache is an empty array', async () => {
    await AsyncStorage.setItem('gofit:weights:uid-1:2026-04-20:2026-04-23', JSON.stringify([]));

    const result = await getWeightSeries('uid-1', '2026-04-20', '2026-04-23');

    expect(result).toEqual([]);
    expect(mockGetDocs).not.toHaveBeenCalled();
  });
});
