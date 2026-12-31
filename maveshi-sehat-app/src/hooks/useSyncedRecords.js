import { useEffect, useRef, useState } from 'react';
import { getProfile, subscribeProfile } from '../utils/profileStore';
import { getRecords, loadRecords, subscribe } from '../utils/recordsStore';
import { subscribeTranslation } from '../utils/translate';

/**
 * Health records of the current user, reloaded when the profile changes.
 * `onProfileChange` receives each updated profile. Also re-renders when translations arrive.
 */
export const useSyncedRecords = (onProfileChange) => {
  const [records, setRecords] = useState(getRecords());
  const [, setTick] = useState(0);
  const onProfileChangeRef = useRef(onProfileChange);
  onProfileChangeRef.current = onProfileChange;

  useEffect(() => {
    const reload = (userName) =>
      loadRecords(userName).then(setRecords).catch((err) => console.log('Error loading health records:', err));

    void reload(getProfile().userName);
    const unsubscribers = [
      subscribeProfile((profile) => {
        onProfileChangeRef.current(profile);
        void reload(profile.userName);
      }),
      subscribe(setRecords),
      subscribeTranslation(() => setTick((tick) => tick + 1)),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  return [records, setRecords];
};
