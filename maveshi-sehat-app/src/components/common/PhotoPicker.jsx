import React from 'react';
import { View, Image, TouchableOpacity, Alert } from 'react-native';
import { Text } from './Text';
import Feather from 'react-native-vector-icons/Feather';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { useTranslation } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/PhotoPickerStyles';

const PICKER_OPTIONS = { mediaType: 'photo', maxWidth: 1024, maxHeight: 1024, quality: 0.8, includeBase64: true };

/** Lets the user attach one photo from the gallery or camera. `photo` is { uri, base64 } or null. */
export default function PhotoPicker({ photo, onChange, galleryLabel, disabled = false }) {
  const styles = useStyles(getStyles);
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();

  const pick = (launcher) => {
    void launcher(PICKER_OPTIONS, (response) => {
      if (response.didCancel) return;
      if (response.errorCode || response.errorMessage) {
        Alert.alert(t('Image Error'), t('Could not open the photo. Please try again.'));
        return;
      }
      const asset = response.assets?.[0];
      if (asset) onChange({ uri: asset.uri, base64: asset.base64 });
    });
  };

  if (photo) {
    return (
      <View style={styles.preview}>
        <Image source={{ uri: photo.uri }} style={styles.previewImage} resizeMode="cover" />
        <TouchableOpacity
          style={styles.removeButton}
          onPress={() => onChange(null)}
          disabled={disabled}
        >
          <Feather name="trash-2" size={14} color="#FFF" />
        </TouchableOpacity>
      </View>
    );
  }

  const renderButton = (icon, iconColor, label, launcher) => (
    <TouchableOpacity
      style={styles.sourceButton}
      onPress={() => pick(launcher)}
      disabled={disabled}
    >
      <Feather name={icon} size={18} color={iconColor} style={styles.sourceIcon} />
      <Text style={styles.sourceText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.sourceRow}>
      {renderButton('image', colors.primary, galleryLabel || t('Gallery'), launchImageLibrary)}
      {renderButton('camera', colors.primary, t('Take Photo'), launchCamera)}
    </View>
  );
}
