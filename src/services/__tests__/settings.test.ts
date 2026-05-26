import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Firestore from 'firebase/firestore';
import { buildDefaultSettings, updateUserSettings } from '../settings';

jest.mock('../firebase', () => ({
  db: {},
}));

jest.mock('firebase/firestore', () => ({
  deleteField: jest.fn(() => 'DELETE_FIELD'),
  doc: jest.fn((_db, ...path: string[]) => ({ path: path.join('/') })),
  getDoc: jest.fn(),
  serverTimestamp: jest.fn(() => 'TIMESTAMP'),
  setDoc: jest.fn(),
}));

const mockGetDoc = Firestore.getDoc as jest.Mock;
const mockSetDoc = Firestore.setDoc as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockGetDoc.mockResolvedValue({
    exists: () => true,
    data: () => ({
      theme: 'system',
      language: 'en',
      weekStart: 'sunday',
      reminders: {
        enabled: true,
        intervalMinutes: 30,
        quietHours: {
          start: '22:00',
          end: '07:00',
        },
      },
      updatedAt: 'server',
    }),
  });
  mockSetDoc.mockResolvedValue(undefined);
});

describe('settings', () => {
  it('does not include reminder settings because reminders are local-only', () => {
    expect(buildDefaultSettings()).toEqual({
      theme: 'system',
      language: 'en',
      weekStart: 'sunday',
    });
  });

  it('removes legacy Firebase reminder fields when user settings are updated', async () => {
    await updateUserSettings('uid-1', { theme: 'dark' });

    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'users/uid-1/settings/prefs' },
      expect.objectContaining({
        theme: 'dark',
        language: 'en',
        weekStart: 'sunday',
        reminders: 'DELETE_FIELD',
        updatedAt: 'TIMESTAMP',
      }),
      { merge: true },
    );
  });
});
