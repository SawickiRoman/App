import AsyncStorage from '@react-native-async-storage/async-storage';
import { signOut } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import app, { auth, firestoreRegion } from './firebase';
import { cancelWaterRemindersAsync } from './notifications';
import { clearLocalSessionId } from './sessionSecurity';
import { cancelWeightReminderAsync } from './weightReminders';

function getDeleteAccountCallable() {
  return httpsCallable<void, { ok: true }>(getFunctions(app, firestoreRegion), 'deleteAccount');
}

async function clearGoFitLocalData(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const goFitKeys = keys.filter((key) => key.startsWith('gofit:'));

  if (goFitKeys.length > 0) {
    await AsyncStorage.multiRemove(goFitKeys);
  }
}

export async function deleteAccount(): Promise<void> {
  await getDeleteAccountCallable()();

  await Promise.allSettled([
    cancelWaterRemindersAsync(),
    cancelWeightReminderAsync(),
    clearGoFitLocalData(),
    clearLocalSessionId(),
  ]);
  await signOut(auth);
}
