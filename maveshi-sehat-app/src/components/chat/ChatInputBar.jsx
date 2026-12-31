import React from 'react';
import { ActivityIndicator, Image, TouchableOpacity, View } from 'react-native';
import { Text, TextInput } from '../common/Text';
import DirectionIcon from '../common/DirectionIcon';
import Feather from 'react-native-vector-icons/Feather';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/ChatInputBarStyles';
import useBottomSpace from '../../hooks/useBottomSpace';

/** Message box, attachment button and, for the doctor, prescription and vaccination. */
export default function ChatInputBar({
  isVet, attachmentUri, onRemoveAttachment, onPrescription, onVaccination, onAttach, attaching,
  text, onChangeText, onSend, sending
}) {
  const bottomSpace = useBottomSpace(8);
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const canSend = !sending && !attaching && (!!text.trim() || !!attachmentUri);
  return (
    <View style={[styles.bar, bottomSpace]}>
      {!!attachmentUri && (
        <View style={styles.preview}>
          <Image source={{ uri: attachmentUri }} style={styles.previewImage} />
          <TouchableOpacity style={styles.icon} onPress={onRemoveAttachment} accessibilityLabel={t('Remove')}>
            <Feather name="x" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      )}
      {isVet && (
        <View style={styles.tools}>
          {[[t('Prescription'), 'file-plus', onPrescription], [t('Vaccination'), 'calendar', onVaccination]].map(([label, icon, onPress]) => (
            <TouchableOpacity key={icon} style={styles.tool} onPress={onPress}>
              <Feather name={icon} size={16} color={colors.primary} />
              <Text style={styles.toolText}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={styles.row}>
        <TouchableOpacity style={styles.icon} onPress={onAttach} disabled={attaching} accessibilityLabel={t('Attach a photo')}>
          {attaching ? <ActivityIndicator size="small" color={colors.primary} /> : <Feather name="image" size={22} color={colors.textSecondary} />}
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          placeholder={t('Type message...')}
          placeholderTextColor={colors.inputPlaceholder}
          value={text}
          onChangeText={onChangeText}
          multiline
        />
        <TouchableOpacity
          style={[styles.send, (canSend ? styles.sendButtonOn : styles.sendButtonOff)]}
          onPress={onSend}
          disabled={!canSend}
          accessibilityLabel={t('Send')}
        >
          {sending
            ? <ActivityIndicator size="small" color={colors.primary} />
            : <DirectionIcon name="send" size={18} color={canSend ? colors.textInverse : colors.textMuted} />}
        </TouchableOpacity>
      </View>
    </View>
  );
}
