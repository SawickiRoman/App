import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { HEALTH_SYNC_INTERVAL_MS, syncHealthConnectIfDue } from '../services/healthSync';

export function useHealthConnectAutoSync(uid: string | null | undefined): void {
  const isSyncingRef = React.useRef(false);

  React.useEffect(() => {
    if (!uid) {
      return undefined;
    }

    const runSyncIfDue = () => {
      if (isSyncingRef.current) {
        return;
      }

      isSyncingRef.current = true;
      void syncHealthConnectIfDue(uid)
        .catch(() => undefined)
        .finally(() => {
          isSyncingRef.current = false;
        });
    };

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        runSyncIfDue();
      }
    };

    runSyncIfDue();
    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
    const intervalId = setInterval(runSyncIfDue, HEALTH_SYNC_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
      appStateSubscription.remove();
    };
  }, [uid]);
}
