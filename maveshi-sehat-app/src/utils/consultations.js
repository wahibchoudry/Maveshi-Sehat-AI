import { Alert } from 'react-native';
import { API_BASE_URL } from '../config';
import { apiFetch } from './apiClient';
import { t } from './translate';

const STATUSES = {
  pending: { label: 'Waiting', tone: 'amber' },
  approved: { label: 'Active', tone: 'green' },
  completed: { label: 'Closed', tone: 'grey' },
  resolved: { label: 'Closed', tone: 'grey' },
  rejected: { label: 'Declined', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'grey' }
};

/** Label and colour tone of a consultation status. */
export const describeStatus = (status) => STATUSES[String(status || '').toLowerCase()] || STATUSES.completed;

export const isPending = (item) => item?.status === 'pending';
export const isActive = (item) => item?.status === 'approved';
export const isOpen = (item) => isPending(item) || isActive(item);

export const OUTCOME_LABELS = {
  fully_recovered: 'Fully Recovered / Treated',
  improving: 'Improving (Home Care Continued)',
  referred: 'Referred to Field Veterinary Hospital'
};

const TYPES = {
  chat: { label: 'Chat', icon: 'message-square' },
  video: { label: 'Video call', icon: 'video' },
  physical: { label: 'Farm visit', icon: 'map-pin' }
};

/** Label and icon of a consultation type. Old rows use longer names, such as "online_chat". */
export const describeType = (type) => {
  const name = String(type || '');
  if (name.includes('video')) return TYPES.video;
  if (name.includes('physical')) return TYPES.physical;
  return TYPES.chat;
};

const plainName = (name) => String(name || '').replace(/^(Dr\.?|ڈاکٹر)\s+/i, '').trim();

// Names and the title before them stay in English in both languages
export const doctorName = (name) => (plainName(name) ? `Dr. ${plainName(name)}` : t('Veterinarian'));

/** The other person in a case, as seen by `role`. */
export const partnerOf = (item, role) => (role === 'vet'
  ? { name: item.farmer_name || t('Farmer'), detail: item.farmer_district, phone: item.farmer_phone }
  : {
      name: doctorName(item.vet_name),
      detail: [item.vet_specialization, item.vet_district].filter(Boolean).join(' · '),
      phone: item.vet_phone
    });

export const initialOf = (name) => (plainName(name) || '?').charAt(0).toUpperCase();

/** Attached AI scan as an object, or null. */
export const parseRecord = (value) => {
  if (!value) return null;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const timeOf = (date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Time for today, "Yesterday", or the date. */
export const formatShortTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  if (date >= midnight) return timeOf(date);
  if (date >= new Date(midnight.getTime() - 24 * 60 * 60 * 1000)) return t('Yesterday');
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

export const formatDate = (value) => (value
  ? new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  : '');

/** "YYYY-MM-DD HH:MM" from the server, as the clock time the farmer chose. */
export const formatVisitTime = (value) => {
  const [year, month, day, hour, minute] = String(value || '').split(/[-: ]/).map(Number);
  if (!day) return '';
  const date = new Date(year, month - 1, day, hour || 0, minute || 0);
  return `${date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${timeOf(date)}`;
};

/** Calls the consultation API. Throws an Error with a message that can be shown. */
export const consultationRequest = async (path, method = 'GET', body = undefined) => {
  let response;
  try {
    response = await apiFetch(`${API_BASE_URL}${path}`, {
      method,
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    });
  } catch {
    throw new Error(t('Please check your internet connection and try again.'));
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ? t(data.error) : t('Something went wrong. Please try again.'));
  return data;
};

export const showError = (err) => Alert.alert(t('Error'), t(err.message));

/** Opens the chat of a case. A request that was never accepted has no chat to show, so it opens its details. */
export const openCase = async (navigation, item, role) => {
  if (!isActive(item) && item.status !== 'completed') {
    navigation.navigate('ConsultationDetails', { consultationId: item.id });
    return;
  }
  try {
    // Old cases may not have a chat yet; the server makes one
    const conversationId = item.conversation_id
      || (await consultationRequest('/api/chat/conversation', 'POST', { consultationId: item.id })).id;
    navigation.navigate('Chat', {
      conversationId,
      consultationId: item.id,
      consultation: item,
      partnerName: partnerOf(item, role).name,
      partnerRole: role === 'vet' ? 'farmer' : 'vet'
    });
  } catch (err) {
    showError(err);
  }
};

export const acceptRequest = (id) => consultationRequest(`/api/consultations/${id}/status`, 'PUT', { status: 'approved' });

/** Asks first, then runs `action` and calls `onDone`. */
const confirmThen = ({ title, message, button, action, onDone }) => Alert.alert(title, message, [
  { text: t('Back'), style: 'cancel' },
  {
    text: button,
    style: 'destructive',
    onPress: async () => {
      try {
        await action();
        onDone();
      } catch (err) {
        showError(err);
      }
    }
  }
]);

export const confirmDecline = (id, onDone) => confirmThen({
  title: t('Decline this request?'),
  message: t('The farmer will be told that you cannot take this case.'),
  button: t('Decline'),
  action: () => consultationRequest(`/api/consultations/${id}/status`, 'PUT', { status: 'rejected' }),
  onDone
});

export const confirmCancel = (id, onDone) => confirmThen({
  title: t('Cancel this request?'),
  message: t('The doctor has not answered yet. You can send a new request at any time.'),
  button: t('Cancel request'),
  action: () => consultationRequest(`/api/consultations/${id}`, 'DELETE'),
  onDone
});

export const confirmRemove = (id, onDone) => confirmThen({
  title: t('Remove from your list?'),
  message: t('You will no longer see this case. The other person keeps their copy.'),
  button: t('Remove'),
  action: () => consultationRequest(`/api/consultations/${id}`, 'DELETE'),
  onDone
});

/** Asks the same doctor to look at a closed case again. */
export const confirmFollowUp = (item, onDone) => Alert.alert(
  t('Request a follow-up?'),
  `${doctorName(item.vet_name)} ${t('will get your request together with this case.')}`,
  [
    { text: t('Back'), style: 'cancel' },
    {
      text: t('Send request'),
      onPress: async () => {
        try {
          await consultationRequest('/api/consultations', 'POST', {
            vet_id: item.vet_id,
            type: 'chat',
            reason: `Follow-up: ${String(item.reason || '').replace(/^(Follow-up: )+/, '')}`,
            follow_up_of: item.id
          });
          onDone();
        } catch (err) {
          showError(err);
        }
      }
    }
  ]
);
