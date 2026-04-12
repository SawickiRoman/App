import * as Location from 'expo-location';

export interface AppLocationResult {
  granted: boolean;
  coords: {
    latitude: number;
    longitude: number;
  } | null;
}

export async function requestCurrentLocation(): Promise<AppLocationResult> {
  const permission = await Location.requestForegroundPermissionsAsync();

  if (permission.status !== 'granted') {
    return { granted: false, coords: null };
  }

  const current = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });

  return {
    granted: true,
    coords: {
      latitude: current.coords.latitude,
      longitude: current.coords.longitude,
    },
  };
}
