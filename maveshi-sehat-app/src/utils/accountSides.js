import { Alert } from 'react-native';
import { consultationRequest } from './consultations';
import { getProfile, updateProfile } from './profileStore';
import { t } from './translate';

// One account can have a farmer and a vet side. `profile.role` is the side that is open on this phone.
const HOMES = { farmer: 'Dashboard', vet: 'VetDashboard' };

/** Which sides the account has, and its vet application: { isVet, application }. */
export const loadSides = () => consultationRequest('/api/account/sides');

export const sendVetApplication = (details) => consultationRequest('/api/account/vet-application', 'POST', details);

const showSide = (navigation, side, screen) => {
  updateProfile({ role: side });
  // Pages of the other side must not stay behind the back button
  const routes = [{ name: HOMES[side] }, ...(screen ? [{ name: screen }] : [])];
  navigation.reset({ index: routes.length - 1, routes });
};

/** Opens the other side of the account, and there `screen` if one is given. The server decides whether that is allowed. */
export const openSide = async (navigation, side, screen) => {
  const { isVet } = side === 'farmer'
    ? await consultationRequest('/api/account/farmer-side', 'POST')
    : await loadSides();
  if (side === 'vet' && !isVet) throw new Error('Your account has no vet side.');
  showSide(navigation, side, screen);
};

/** Takes someone whose vet access was removed back to the farmer side. */
export const leaveLostVetSide = (navigation, { isVet }) => {
  if (isVet || getProfile().role !== 'vet') return;
  showSide(navigation, 'farmer');
  Alert.alert(t('Your vet access was removed'), t('You can still use the farmer side. Contact support if this is a mistake.'));
};
