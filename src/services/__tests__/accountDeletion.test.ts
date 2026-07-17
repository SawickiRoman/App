const mockCallable = jest.fn();
const mockGetFunctions = jest.fn(() => ({ region: 'europe-west3' }));
const mockHttpsCallable = jest.fn(() => mockCallable);
const mockSignOut = jest.fn();
const mockGetAllKeys = jest.fn();
const mockMultiRemove = jest.fn();
const mockCancelWaterReminders = jest.fn();
const mockCancelWeightReminder = jest.fn();
const mockClearLocalSessionId = jest.fn();

jest.mock('firebase/functions', () => ({
  getFunctions: mockGetFunctions,
  httpsCallable: mockHttpsCallable,
}));

jest.mock('firebase/auth', () => ({
  signOut: mockSignOut,
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getAllKeys: mockGetAllKeys,
    multiRemove: mockMultiRemove,
  },
}));

jest.mock('../firebase', () => ({
  __esModule: true,
  auth: { id: 'firebase-auth' },
  default: { id: 'firebase-app' },
  firestoreRegion: 'europe-west3',
}));

jest.mock('../notifications', () => ({
  cancelWaterRemindersAsync: mockCancelWaterReminders,
}));

jest.mock('../weightReminders', () => ({
  cancelWeightReminderAsync: mockCancelWeightReminder,
}));

jest.mock('../sessionSecurity', () => ({
  clearLocalSessionId: mockClearLocalSessionId,
}));

const { deleteAccount } = require('../accountDeletion') as typeof import('../accountDeletion');

beforeEach(() => {
  jest.clearAllMocks();
  mockCallable.mockResolvedValue({ data: { ok: true } });
  mockGetAllKeys.mockResolvedValue([
    'gofit:user:user-1',
    'other-app:key',
    'gofit:day:user-1:2026-07-17',
  ]);
  mockMultiRemove.mockResolvedValue(undefined);
  mockCancelWaterReminders.mockResolvedValue(undefined);
  mockCancelWeightReminder.mockResolvedValue(undefined);
  mockClearLocalSessionId.mockResolvedValue(undefined);
  mockSignOut.mockResolvedValue(undefined);
});

it('deletes remotely before clearing GoFit data, reminders, session, and local auth', async () => {
  await deleteAccount();

  expect(mockGetFunctions).toHaveBeenCalledWith({ id: 'firebase-app' }, 'europe-west3');
  expect(mockHttpsCallable).toHaveBeenCalledWith({ region: 'europe-west3' }, 'deleteAccount');
  expect(mockCallable).toHaveBeenCalledTimes(1);
  expect(mockCancelWaterReminders).toHaveBeenCalledTimes(1);
  expect(mockCancelWeightReminder).toHaveBeenCalledTimes(1);
  expect(mockMultiRemove).toHaveBeenCalledWith([
    'gofit:user:user-1',
    'gofit:day:user-1:2026-07-17',
  ]);
  expect(mockClearLocalSessionId).toHaveBeenCalledTimes(1);
  expect(mockSignOut).toHaveBeenCalledWith({ id: 'firebase-auth' });
  expect(mockCallable.mock.invocationCallOrder[0]).toBeLessThan(
    mockCancelWaterReminders.mock.invocationCallOrder[0],
  );
});

it('does not clear local state when remote deletion fails', async () => {
  const remoteError = new Error('remote deletion failed');
  mockCallable.mockRejectedValueOnce(remoteError);

  await expect(deleteAccount()).rejects.toBe(remoteError);

  expect(mockCancelWaterReminders).not.toHaveBeenCalled();
  expect(mockCancelWeightReminder).not.toHaveBeenCalled();
  expect(mockGetAllKeys).not.toHaveBeenCalled();
  expect(mockClearLocalSessionId).not.toHaveBeenCalled();
  expect(mockSignOut).not.toHaveBeenCalled();
});

it('preserves AsyncStorage keys that do not belong to GoFit', async () => {
  await deleteAccount();

  expect(mockMultiRemove).not.toHaveBeenCalledWith(expect.arrayContaining(['other-app:key']));
});

it('still signs out after remotely successful deletion when local cleanup steps fail', async () => {
  mockCancelWaterReminders.mockRejectedValueOnce(new Error('water cleanup failed'));
  mockMultiRemove.mockRejectedValueOnce(new Error('cache cleanup failed'));
  mockClearLocalSessionId.mockRejectedValueOnce(new Error('session cleanup failed'));

  await expect(deleteAccount()).resolves.toBeUndefined();

  expect(mockCancelWeightReminder).toHaveBeenCalledTimes(1);
  expect(mockSignOut).toHaveBeenCalledWith({ id: 'firebase-auth' });
});
