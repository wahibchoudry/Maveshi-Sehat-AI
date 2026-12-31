import { NativeModules } from 'react-native';
import { saveSession } from './sessionStore';

const { LayoutDirection } = NativeModules;

const BASE_URL = 'https://maveshi-sehat-api.onrender.com';

const DEFAULT_PROFILE = {
  userId: null,
  token: null,
  userName: '',
  fullName: '',
  phone: '',
  email: '',
  location: '',
  role: '',
  specialization: '',
  license: '',
  pvmcNumber: '',
  language: LayoutDirection?.language || 'English',
  hasChosenLanguage: !!LayoutDirection?.chosenByUser,
  enforceAdminLanguage: true,
  isDarkMode: false
};

let profile = { ...DEFAULT_PROFILE };

let listeners = [];

export const getProfile = () => profile;

export const updateProfile = (newProfile) => {
  const { language, hasChosenLanguage } = profile;
  profile = { ...profile, ...newProfile };
  if (profile.language !== language || profile.hasChosenLanguage !== hasChosenLanguage) {
    LayoutDirection?.saveLanguage(profile.language, !!profile.hasChosenLanguage);
  }
  listeners.forEach(listener => {
    try {
      listener(profile);
    } catch (e) {
      console.error("Error in profileStore listener:", e);
    }
  });

  // Automatically persist session changes if a user is logged in
  if (profile.userId) {
    saveSession(profile).catch(() => {});
  }
};

/** Continues a saved session. The phone's own note of the language is newer than the session's. */
export const restoreSession = (session) => {
  const { language, hasChosenLanguage } = LayoutDirection?.language ? profile : session;
  updateProfile({ ...session, language, hasChosenLanguage });
};

/** Forgets the user, but not the language of the app. */
export const resetProfile = () => {
  const { language, hasChosenLanguage, enforceAdminLanguage } = profile;
  profile = { ...DEFAULT_PROFILE, language, hasChosenLanguage, enforceAdminLanguage };
  listeners.forEach(listener => {
    try {
      listener(profile);
    } catch (e) {
      console.error("Error in profileStore listener during reset:", e);
    }
  });
};

export const setDarkMode = (isDark) => {
  updateProfile({ isDarkMode: Boolean(isDark) });
};

export const toggleDarkMode = () => {
  updateProfile({ isDarkMode: !profile.isDarkMode });
};

export const setUserLanguage = (lang) => {
  updateProfile({ language: lang, hasChosenLanguage: true });
};

export const subscribeProfile = (listener) => {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter(l => l !== listener);
  };
};

export const syncSystemLanguage = async () => {
  try {
    const res = await fetch(`${BASE_URL}/api/app/settings`);
    if (res.ok) {
      const data = await res.json();
      if (data) {
        const isEnforced = data.enforceAdminLanguage !== false;
        if (isEnforced) {
          const targetLang = (data.language === 'Urdu') ? 'Urdu' : 'English';
          if (profile.language !== targetLang || profile.enforceAdminLanguage !== true) {
            updateProfile({ language: targetLang, enforceAdminLanguage: true });
          }
        } else {
          const updates = { enforceAdminLanguage: false };
          if (!profile.hasChosenLanguage && data.language) {
            const chosenLang = (data.language === 'Urdu') ? 'Urdu' : 'English';
            if (profile.language !== chosenLang) {
              updates.language = chosenLang;
            }
          }
          if (profile.enforceAdminLanguage !== false || updates.language) {
            updateProfile(updates);
          }
        }
      }
    }
  } catch (e) {
    // network or server offline, maintain current language
  }
};
