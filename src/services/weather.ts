import Constants from 'expo-constants';

export interface WeatherSnapshot {
  tempC: number;
  isHot: boolean;
}

const weatherFunctionUrl = Constants.expoConfig?.extra?.weatherFunctionUrl as string | undefined;

export async function getWeather(lat: number, lon: number): Promise<WeatherSnapshot> {
  if (!weatherFunctionUrl) {
    throw new Error('WEATHER_FUNCTION_URL is not configured');
  }

  const response = await fetch(`${weatherFunctionUrl}?lat=${lat}&lon=${lon}`);

  if (!response.ok) {
    throw new Error(`Weather request failed with ${response.status}`);
  }

  return (await response.json()) as WeatherSnapshot;
}
