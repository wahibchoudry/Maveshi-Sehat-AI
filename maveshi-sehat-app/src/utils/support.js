import { Alert, Linking } from 'react-native';
import { t } from './translate';

const SUPPORT_EMAIL = 'support@maveshisehat.ai';
const SUPPORT_PHONE = '923054758667';

const openLink = async (url, unavailableMessage) => {
  try {
    // Android only answers canOpenURL reliably for mail and phone links
    if (!url.startsWith('https:') && !(await Linking.canOpenURL(url))) {
      Alert.alert(t('Support unavailable'), t(unavailableMessage));
      return;
    }
    await Linking.openURL(url);
  } catch (error) {
    console.error('Unable to open support link:', error);
    Alert.alert(t('Support unavailable'), t(unavailableMessage));
  }
};

export const openSupportEmail = (subject, body) =>
  openLink(
    `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    'No email application is available on this device.'
  );

export const openSupportPhone = () =>
  openLink(`tel:+${SUPPORT_PHONE}`, 'Calling is not available on this device.');

export const openSupportWhatsApp = (text) =>
  openLink(`https://wa.me/${SUPPORT_PHONE}?text=${encodeURIComponent(text)}`, 'WhatsApp is not available on this device.');
