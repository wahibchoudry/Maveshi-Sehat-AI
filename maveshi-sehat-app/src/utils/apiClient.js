import { Alert } from 'react-native';
import io from 'socket.io-client';
import { API_BASE_URL } from '../config';
import { getProfile, resetProfile } from './profileStore';
import { clearSession } from './sessionStore';
import { t } from './translate';

let navigationRef = null;

export const setApiNavigationRef = (ref) => {
  navigationRef = ref;
};

const handleSessionExpired = async (usedToken) => {
  // Several requests can fail together, or fail after a new login: only act on the current session
  if (getProfile().token !== usedToken) return;
  const title = t('Session Expired', 'سیشن ختم ہو گیا');
  const message = t('Please log in again to continue.', 'جاری رکھنے کے لیے دوبارہ لاگ ان کریں۔');
  resetProfile();
  await clearSession();
  if (navigationRef?.isReady?.()) {
    navigationRef.reset({ index: 0, routes: [{ name: 'Login' }] });
  }
  Alert.alert(title, message);
};

/**
 * fetch() for our backend: adds the login token, and returns the user to Login if it is rejected.
 * Use plain fetch() for third-party APIs so the token is never sent to them.
 */
export const apiFetch = async (url, options = {}) => {
  const { token } = getProfile();
  if (!token || !url.startsWith(`${API_BASE_URL}/`)) return fetch(url, options);

  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` }
  });
  if (response.status === 401) await handleSessionExpired(token);
  return response;
};

/** Authenticated Socket.IO connection. The server joins the user's personal room from the token. */
export const createSocket = (options = {}) => {
  const socket = io(API_BASE_URL, {
    ...options,
    autoConnect: !!getProfile().token,
    auth: (cb) => cb({ token: getProfile().token })
  });
  // Socket.IO reconnects by itself after a network problem, but not after the server turned the connection down
  socket.on('connect_error', (err) => {
    if (err.message !== 'server_error') return;
    setTimeout(() => { if (getProfile().token && !socket.connected) socket.connect(); }, 5000);
  });
  return socket;
};
