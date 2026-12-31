import { Alert } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { t } from './translate';

/** Picks a photo for a forum post or reply and passes it to `onPicked` in the form FormData needs. */
export const pickForumImage = (source, namePrefix, onPicked) => {
  const picker = source === 'camera' ? launchCamera : launchImageLibrary;
  picker({ mediaType: 'photo', quality: 0.8, maxWidth: 1280, maxHeight: 1280 }, (res) => {
    if (res.didCancel) return;
    if (res.errorCode) {
      Alert.alert(t('Image Error'), t('Could not open the photo. Please try again.'));
      return;
    }
    const asset = res.assets?.[0];
    if (!asset) return;
    onPicked({
      uri: asset.uri,
      name: asset.fileName || `${namePrefix}_${Date.now()}.jpg`,
      type: asset.type || 'image/jpeg',
    });
  });
};

export const getForumTimeAgo = (dateStr) => {
  if (!dateStr) return '';
  const seconds = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  const days = Math.floor(seconds / 86400);
  if (days >= 1) return days === 1 ? t('1 day ago') : `${days} ${t('days ago')}`;
  const hours = Math.floor(seconds / 3600);
  if (hours >= 1) return hours === 1 ? t('1 hour ago') : `${hours} ${t('hours ago')}`;
  const mins = Math.floor(seconds / 60);
  if (mins >= 1) return mins === 1 ? t('1 min ago') : `${mins} ${t('mins ago')}`;
  return t('just now');
};

export const getAvatarLetter = (name) => (name ? name.trim().charAt(0).toUpperCase() : 'U');
