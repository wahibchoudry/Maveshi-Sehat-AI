import { AppState, PermissionsAndroid, Platform } from 'react-native';
import notifee, { AndroidImportance, EventType } from '@notifee/react-native';
import {
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  setBackgroundMessageHandler
} from '@react-native-firebase/messaging';
import { apiFetch, createSocket } from '../utils/apiClient';
import { getProfile, subscribeProfile } from '../utils/profileStore';
import { openSide } from '../utils/accountSides';
import { showError } from '../utils/consultations';
import { whenStarted } from '../utils/whenStarted';
import { LIGHT_THEME } from '../utils/theme';

const BASE_URL = 'https://maveshi-sehat-api.onrender.com';

// While the app is on screen it shows notifications itself. Otherwise Android shows the push
// message, also on the lock screen and when the app is closed.

const { HIGH, DEFAULT } = AndroidImportance;

const GENERAL_CHANNEL = 'maveshi_general';
const CHANNELS = [
  { id: 'maveshi_heat_alerts', name: 'Livestock Heat & Emergency Alerts', importance: HIGH, types: ['heat_alert'] },
  { id: 'maveshi_consultations', name: 'Consultations & Cases', importance: HIGH, types: ['consultation', 'vaccination'] },
  { id: 'maveshi_messages', name: 'Chat & Prescriptions', importance: HIGH, types: ['chat', 'prescription'] },
  { id: 'maveshi_calls', name: 'Missed Calls', importance: HIGH, types: ['call'] },
  { id: GENERAL_CHANNEL, name: 'General Announcements', importance: DEFAULT, types: [] }
];

const channelOf = (type) => CHANNELS.find(({ types }) => types.includes(type))?.id || GENERAL_CHANNEL;

// Screens a notification may open, apart from chats
const TARGET_SCREENS = new Set([
  'MyConsultations', 'VetConsultations', 'Vaccination', 'HeatAlert', 'Subscription', 'Notifications', 'VetNotificationCenter', 'Profile'
]);

// The side of the account a screen belongs to. The others are on both.
const SCREEN_SIDES = { MyConsultations: 'farmer', Vaccination: 'farmer', HeatAlert: 'farmer', Subscription: 'farmer', VetConsultations: 'vet' };
const VET_SCREENS = { Notifications: 'VetNotificationCenter', Profile: 'VetProfile' };

let navigationRef = null;
let pushWorks = false; // Set once the server has this phone's token and can send to it
let socket = null;

export const setNotificationNavigationRef = (ref) => {
  navigationRef = ref;
};

const createChannels = () => Promise.all(CHANNELS.map(({ id, name, importance }) => (
  notifee.createChannel({ id, name, importance, sound: 'default', vibration: true })
)));

const askPermission = async () => {
  if (Platform.Version >= 33) await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
};

/** Tells the server where to send this user's notifications, and in which language. */
const registerPhone = async (fcmToken) => {
  try {
    const res = await apiFetch(`${BASE_URL}/api/notifications/register-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fcmToken, platform: Platform.OS, language: getProfile().language, ringsCalls: true })
    });
    pushWorks = (await res.json()).pushEnabled === true;
  } catch (e) {
    console.warn('Could not register this phone for notifications:', e.message);
  }
};

const registerCurrentPhone = async () => {
  try {
    await registerPhone(await getToken(getMessaging()));
  } catch (e) {
    console.warn('Push notifications are not available:', e.message); // No internet or no Google Play services
  }
};

const unregisterPhone = async () => {
  const { token } = getProfile();
  if (!token) return;
  const fcmToken = await getToken(getMessaging());
  // Plain fetch: an expired login must not interrupt the logout with a "session expired" message
  await fetch(`${BASE_URL}/api/notifications/unregister-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fcmToken })
  });
};

/** Stops this phone receiving the current user's notifications. Gives up after 5 seconds so logout still works offline. */
export const unregisterCurrentDevice = async () => {
  try {
    await Promise.race([
      unregisterPhone(),
      new Promise((resolve) => { setTimeout(resolve, 5000); })
    ]);
  } catch (e) {
    console.warn('Could not unregister this phone from notifications:', e.message);
  }
};

/** The user is looking at this conversation, so its messages need no notification. */
const isChatOnScreen = (conversationId) => {
  const route = navigationRef?.getCurrentRoute?.();
  return AppState.currentState === 'active'
    && !!conversationId
    && route?.name === 'Chat'
    && String(route.params?.conversationId) === String(conversationId);
};

const show = async ({ title, body, data }) => {
  if (isChatOnScreen(data.conversationId)) return;
  try {
    await notifee.displayNotification({
      // The same notification can arrive by socket and by push; one replaces the other
      ...(data.notificationId && { id: String(data.notificationId) }),
      title,
      body,
      data: Object.fromEntries(
        Object.entries(data).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, String(value)])
      ),
      android: {
        channelId: channelOf(data.type),
        smallIcon: 'ic_notification',
        color: LIGHT_THEME.primary,
        onlyAlertOnce: true,
        pressAction: { id: 'default' }
      }
    });
  } catch (e) {
    console.warn('Could not show a notification:', e.message);
  }
};

const showFromPush = ({ notification, data }) => {
  if (!notification) return; // Starts or stops the ringing of a call (IncomingCallReceiver.kt)
  void show({ title: notification.title || 'Maveshi Sehat', body: notification.body || '', data: data || {} });
};

const showFromSocket = (item) => {
  if (item.data?.callId) return; // Rings already (CallContext)
  if (item.muted) return; // Turned off in the profile; it is still listed under the bell
  // In the background the push message is shown instead
  if (pushWorks && AppState.currentState !== 'active') return;
  const [first, second] = getProfile().language === 'Urdu' ? ['ur', 'en'] : ['en', 'ur'];
  const pick = (field) => item[`${field}_${first}`] || item[`${field}_${second}`] || '';
  void show({
    title: pick('title'),
    body: pick('message'),
    data: {
      targetScreen: item.type === 'heat_alert' ? 'HeatAlert' : 'Notifications',
      ...item.data,
      type: item.type,
      notificationId: item.id
    }
  });
};

const openChat = (data) => {
  const { fullName, role } = getProfile();
  const partnerName = data.callerName || data.senderName;
  navigationRef.navigate({
    name: 'Chat',
    params: {
      conversationId: data.conversationId,
      // The empty values replace those of a chat that is already open
      consultationId: undefined,
      consultation: undefined,
      partnerName: partnerName || undefined,
      userName: fullName,
      userRole: role,
      ...(data.callerRole && { partnerRole: data.callerRole })
    },
    merge: true,
    pop: true
  });
};

/** Opens the screen a notification is about. */
export const handleNotificationPress = (data) => {
  if (!navigationRef || !data) return;
  if (data.conversationId && (data.type === 'call' || data.targetScreen === 'Chat')) {
    openChat(data);
    return;
  }
  const screen = data.targetScreen || (data.type === 'heat_alert' ? 'HeatAlert' : null);
  if (!TARGET_SCREENS.has(screen)) return;
  const { role } = getProfile();
  if (SCREEN_SIDES[screen] && SCREEN_SIDES[screen] !== role) {
    openSide(navigationRef, SCREEN_SIDES[screen], screen).catch(showError);
    return;
  }
  navigationRef.navigate((role === 'vet' && VET_SCREENS[screen]) || screen);
};

const openWhenStarted = (data) => {
  if (data && navigationRef) whenStarted(navigationRef, () => handleNotificationPress(data));
};

export const stopSocketNotifications = () => {
  socket?.disconnect();
  socket = null;
};

/** Starts notifications for the signed-in user. Returns a function that stops them. */
export const initNotifications = async (userId) => {
  if (!userId) return undefined;
  stopSocketNotifications();
  socket = createSocket();
  socket.on('new_notification', showFromSocket);

  const stops = [stopSocketNotifications];
  try {
    await createChannels();
    await askPermission();

    const messaging = getMessaging();
    let { language } = getProfile();
    stops.push(
      onTokenRefresh(messaging, registerPhone),
      onMessage(messaging, showFromPush),
      onNotificationOpenedApp(messaging, ({ data }) => openWhenStarted(data)),
      notifee.onForegroundEvent(({ type, detail }) => {
        if (type === EventType.PRESS) openWhenStarted(detail.notification?.data);
      }),
      subscribeProfile((profile) => {
        if (profile.language === language || profile.userId !== userId) return;
        language = profile.language;
        void registerCurrentPhone();
      })
    );
    void registerCurrentPhone();

    const [pushed, shown] = await Promise.all([getInitialNotification(messaging), notifee.getInitialNotification()]);
    openWhenStarted(pushed?.data || shown?.notification?.data);
  } catch (e) {
    console.warn('Could not start notifications:', e.message);
  }
  return () => stops.forEach((stop) => stop());
};

/** Has to run before the app is drawn, because Android can start the app only for a notification. */
export const setupBackgroundNotificationHandler = () => {
  notifee.onBackgroundEvent(async ({ type, detail }) => {
    if (type === EventType.PRESS) openWhenStarted(detail.notification?.data);
  });
  try {
    // Android shows the message by itself; Firebase only expects a handler to be there
    setBackgroundMessageHandler(getMessaging(), async () => {});
  } catch (e) {
    console.warn('Push notifications are not available:', e.message);
  }
};

// ==========================================
// REST API Helpers for Notification Center
// ==========================================

export const fetchNotifications = async (userId, type = 'all') => {
  try {
    const typeParam = type && type !== 'all' ? `&type=${encodeURIComponent(type)}` : '';
    const res = await apiFetch(`${BASE_URL}/api/notifications?userId=${userId}${typeParam}`);
    if (res.ok) {
      const data = await res.json();
      return {
        notifications: data.notifications || [],
        unreadCount: data.unreadCount || 0
      };
    }
  } catch (e) {
    console.warn('Error fetching notifications:', e.message);
  }
  return { notifications: [], unreadCount: 0 };
};

export const fetchUnreadCount = async (userId) => {
  try {
    const res = await apiFetch(`${BASE_URL}/api/notifications/unread-count?userId=${userId}`);
    if (res.ok) {
      const data = await res.json();
      return data.count || 0;
    }
  } catch (e) {
    console.warn('Error fetching unread count:', e.message);
  }
  return 0;
};

export const markNotificationAsRead = async (id) => {
  try {
    const res = await apiFetch(`${BASE_URL}/api/notifications/${id}/read`, {
      method: 'PUT'
    });
    return res.ok;
  } catch (e) {
    return false;
  }
};

export const markAllNotificationsAsRead = async (userId) => {
  if (!userId) return false;
  try {
    const res = await apiFetch(`${BASE_URL}/api/notifications/read-all?userId=${encodeURIComponent(userId)}`, {
      method: 'PUT',
      headers: { 
        'Content-Type': 'application/json',
        'x-user-id': String(userId)
      },
      body: JSON.stringify({ userId })
    });
    return res.ok;
  } catch (e) {
    return false;
  }
};

export const deleteNotification = async (id) => {
  try {
    const res = await apiFetch(`${BASE_URL}/api/notifications/${id}`, {
      method: 'DELETE'
    });
    return res.ok;
  } catch (e) {
    return false;
  }
};

export const clearAllNotifications = async (userId, notifList = []) => {
  if (!userId) return false;
  try {
    let success = false;

    // 1. Try POST to /api/notifications/clear-all
    try {
      const resPost = await apiFetch(`${BASE_URL}/api/notifications/clear-all?userId=${encodeURIComponent(userId)}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(userId)
        },
        body: JSON.stringify({ userId })
      });
      if (resPost.ok) success = true;
    } catch (e) {}

    // 2. Try DELETE to /api/notifications/clear-all
    if (!success) {
      try {
        const resDel = await apiFetch(`${BASE_URL}/api/notifications/clear-all?userId=${encodeURIComponent(userId)}`, {
          method: 'DELETE',
          headers: { 
            'Content-Type': 'application/json',
            'x-user-id': String(userId)
          },
          body: JSON.stringify({ userId })
        });
        if (resDel.ok) success = true;
      } catch (e) {}
    }

    // 3. Robust Fail-Safe: If batch endpoint failed, delete each notification individually by ID
    if (!success && Array.isArray(notifList) && notifList.length > 0) {
      await Promise.all(
        notifList.map(item => item?.id ? deleteNotification(item.id) : Promise.resolve())
      );
      success = true;
    }

    return success;
  } catch (e) {
    if (Array.isArray(notifList) && notifList.length > 0) {
      try {
        await Promise.all(notifList.map(item => item?.id ? deleteNotification(item.id) : Promise.resolve()));
        return true;
      } catch (err) {}
    }
    return false;
  }
};

export const fetchNotificationPreferences = async () => {
  try {
    const res = await apiFetch(`${BASE_URL}/api/notifications/preferences`);
    if (res.ok) {
      const data = await res.json();
      return data.preferences || null;
    }
  } catch (e) {
    console.warn('Error fetching preferences:', e.message);
  }
  return null;
};

export const saveNotificationPreferences = async (preferences) => {
  try {
    const res = await apiFetch(`${BASE_URL}/api/notifications/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(preferences)
    });
    return res.ok;
  } catch (e) {
    return false;
  }
};
