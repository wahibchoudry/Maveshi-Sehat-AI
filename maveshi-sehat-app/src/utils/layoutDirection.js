import { NativeModules } from 'react-native';
import { getProfile, subscribeProfile } from './profileStore';
import { saveSession } from './sessionStore';

const { LayoutDirection } = NativeModules;

// Nothing is lost if the app starts again from these
const SAFE_SCREENS = new Set(['Welcome', 'Login', 'Dashboard', 'Profile', 'VetDashboard', 'VetProfile']);
const SETTLE_MS = 600;

/** Starts the app again in the other direction when the language changes between English and Urdu. */
export const followLanguageDirection = (navigationRef) => {
  let timer = null;
  const needsRestart = () => LayoutDirection
    && (getProfile().language === 'Urdu') !== LayoutDirection.isRtl
    && navigationRef.isReady()
    && SAFE_SCREENS.has(navigationRef.getCurrentRoute()?.name);

  const check = () => {
    clearTimeout(timer);
    if (!needsRestart()) return;
    timer = setTimeout(async () => {
      if (!needsRestart()) return;
      await saveSession(getProfile());
      LayoutDirection.restart(getProfile().language === 'Urdu');
    }, SETTLE_MS);
  };

  const stopProfile = subscribeProfile(check);
  const stopNavigation = navigationRef.addListener('state', check);
  return () => {
    clearTimeout(timer);
    stopProfile();
    stopNavigation();
  };
};
