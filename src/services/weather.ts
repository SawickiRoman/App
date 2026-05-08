import { getFunctions, httpsCallable } from 'firebase/functions';
import app, { firestoreRegion } from './firebase';

export interface WeatherSnapshot {
  tempC: number;
  isHot: boolean;
  locationName: string;
}

export async function getWeather(lat: number, lon: number): Promise<WeatherSnapshot> {
  const functions = getFunctions(app, firestoreRegion);
  const callable = httpsCallable<{ lat: number; lon: number }, WeatherSnapshot>(
    functions,
    'getWeather',
  );
  const response = await callable({ lat, lon });

  return response.data;
}
