import React from 'react';
import { View, TouchableOpacity, Modal, StatusBar } from 'react-native';
import { Text } from '../common/Text';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { initialOf } from '../../utils/consultations';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/AudioCallModalStyles';

function CallButton({ icon, label, active, onPress }) {
  const styles = useStyles(getStyles);
  return (
    <TouchableOpacity style={styles.control} onPress={onPress} accessibilityLabel={label}>
      <View style={[styles.controlCircle, active && styles.controlActive]}>
        <Feather name={icon} size={24} color={active ? '#0E1513' : '#FFF'} />
      </View>
      <Text style={styles.controlLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

/** The screen of a voice call, for both the caller and the person who answered. */
export default function AudioCallModal({
  visible,
  callStatus,
  callDuration,
  formatCallDuration,
  isPeerPresent,
  isMuted,
  isSpeakerOn,
  partnerName,
  partnerRole,
  onToggleMute,
  onToggleSpeaker,
  onEndCall
}) {
  const styles = useStyles(getStyles);
  let status = t('Connecting...');
  if (isPeerPresent) status = formatCallDuration(callDuration);
  else if (callStatus === 'calling') status = t('Ringing...');

  return (
    <Modal visible={visible} statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={onEndCall}>
      <View style={styles.screen}>
        <StatusBar barStyle="light-content" backgroundColor="#0E1513" />

        <View style={styles.person}>
          <Text style={styles.kind}>{t('Voice Call')}</Text>
          <View style={[styles.avatar, isPeerPresent && styles.avatarConnected]}>
            <Text style={styles.avatarText}>{initialOf(partnerName)}</Text>
          </View>
          <Text style={styles.name}>{partnerName}</Text>
          <Text style={styles.role}>{partnerRole === 'vet' ? t('Veterinarian') : t('Farmer')}</Text>
          <Text style={styles.status}>{status}</Text>
        </View>

        <View style={styles.controls}>
          <CallButton
            icon={isMuted ? 'mic-off' : 'mic'}
            label={isMuted ? t('Unmute') : t('Mute')}
            active={isMuted}
            onPress={onToggleMute}
          />
          <CallButton icon="volume-2" label={t('Speaker')} active={isSpeakerOn} onPress={onToggleSpeaker} />
          <TouchableOpacity style={styles.control} onPress={onEndCall} accessibilityLabel={t('End Call')}>
            <View style={[styles.controlCircle, styles.endCircle]}>
              <MaterialCommunityIcons name="phone-hangup" size={28} color="#FFF" />
            </View>
            <Text style={styles.controlLabel}>{t('End Call')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
