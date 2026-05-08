import { getFunctions, httpsCallable } from 'firebase/functions';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import app, { firestoreRegion } from './firebase';

const SESSION_ID_KEY = 'gofit.security-session-id';

interface SessionHeartbeatRequest {
  sessionId: string;
  deviceName: string;
}

function getRecordSessionHeartbeatCallable() {
  return httpsCallable<SessionHeartbeatRequest, { ok: true }>(
    getFunctions(app, firestoreRegion),
    'recordSessionHeartbeat',
  );
}

function getSignOutAllDevicesCallable() {
  return httpsCallable<void, { ok: true }>(getFunctions(app, firestoreRegion), 'signOutAllDevices');
}

async function getOrCreateSessionId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(SESSION_ID_KEY);

  if (existing) {
    return existing;
  }

  const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  await SecureStore.setItemAsync(SESSION_ID_KEY, sessionId);
  return sessionId;
}

export async function recordSessionHeartbeat(): Promise<void> {
  const sessionId = await getOrCreateSessionId();
  const deviceName =
    Constants.deviceName ??
    Constants.platform?.android?.versionCode?.toString() ??
    'Unknown device';
  await getRecordSessionHeartbeatCallable()({ sessionId, deviceName });
}

export async function signOutAllDevices(): Promise<void> {
  await getSignOutAllDevicesCallable()();
}

export async function clearLocalSessionId(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_ID_KEY);
}
