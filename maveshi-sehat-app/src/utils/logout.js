import { resetProfile } from './profileStore';
import { clearSession } from './sessionStore';
import { clearSessionAiMessages } from './aiChatSessionStore';
import { unregisterCurrentDevice } from '../services/notificationService';

/** Ends the session on this phone and returns to the Welcome screen. */
export const logout = async (navigation) => {
  // Needs the login token, so it has to happen before the session is cleared
  await unregisterCurrentDevice();
  await clearSession();
  resetProfile();
  clearSessionAiMessages();
  navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
};
