import { getWeather } from '../weather';

const mockHttpsCallable = jest.fn<unknown, [unknown, string]>();
const mockGetFunctions = jest.fn<unknown, [unknown, string]>(() => ({ app: 'functions' }));

jest.mock('firebase/functions', () => ({
  getFunctions: (app: unknown, region: string) => mockGetFunctions(app, region),
  httpsCallable: (functions: unknown, name: string) => mockHttpsCallable(functions, name),
}));

jest.mock('../firebase', () => ({
  default: { name: '[DEFAULT]' },
  firestoreRegion: 'europe-west3',
}));

describe('getWeather', () => {
  it('calls the authenticated callable weather function with coordinates', async () => {
    const callable = jest.fn(async () => ({
      data: { tempC: 21, isHot: false, locationName: 'Warsaw' },
    }));
    mockHttpsCallable.mockReturnValueOnce(callable);

    await expect(getWeather(52.23, 21.01)).resolves.toEqual({
      tempC: 21,
      isHot: false,
      locationName: 'Warsaw',
    });

    expect(mockGetFunctions).toHaveBeenCalledWith(expect.anything(), 'europe-west3');
    expect(mockHttpsCallable).toHaveBeenCalledWith(expect.anything(), 'getWeather');
    expect(callable).toHaveBeenCalledWith({ lat: 52.23, lon: 21.01 });
  });
});
