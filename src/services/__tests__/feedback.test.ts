const mockCallable = jest.fn();
const mockGetFunctions = jest.fn((_app: unknown, _region: string) => ({ app: 'functions' }));
const mockHttpsCallable = jest.fn((_functions: unknown, _name: string) => mockCallable);

jest.mock('firebase/functions', () => ({
  getFunctions: (...args: [unknown, string]) => mockGetFunctions(...args),
  httpsCallable: (functions: unknown, name: string) => mockHttpsCallable(functions, name),
}));

jest.mock('../firebase', () => ({
  __esModule: true,
  default: { name: 'app' },
  firestoreRegion: 'europe-west3',
}));

describe('feedback service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.resetModules();
    mockCallable.mockResolvedValue({ data: { ok: true } });
  });

  it('calls the submitFeedback function with trimmed feedback text', async () => {
    const { submitFeedback } = require('../feedback') as typeof import('../feedback');

    await submitFeedback('  Please add weekly charts.  ');

    expect(mockGetFunctions).toHaveBeenCalledWith({ name: 'app' }, 'europe-west3');
    expect(mockHttpsCallable).toHaveBeenCalledWith({ app: 'functions' }, 'submitFeedback');
    expect(mockCallable).toHaveBeenCalledWith({ message: 'Please add weekly charts.' });
  });

  it('rejects empty feedback before calling Firebase', async () => {
    const { submitFeedback } = require('../feedback') as typeof import('../feedback');

    await expect(submitFeedback('   ')).rejects.toThrow('Feedback message is required.');
    expect(mockCallable).not.toHaveBeenCalled();
  });
});
