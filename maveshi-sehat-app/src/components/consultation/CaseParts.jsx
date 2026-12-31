import React from 'react';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import { Text } from '../common/Text';
import Feather from 'react-native-vector-icons/Feather';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import {
  describeStatus, describeType, formatShortTime, formatVisitTime, initialOf, partnerOf
} from '../../utils/consultations';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/CasePartsStyles';
import Pill from '../common/Pill';

export function StatusPill({ status }) {
  const { label, tone } = describeStatus(status);
  return <Pill label={t(label)} tone={tone} />;
}

/** Round picture with the first letter of a name. */
export function Avatar({ name, large = false }) {
  const styles = useStyles(getStyles);
  return (
    <View style={[styles.avatar, large && styles.avatarLarge]}>
      <Text style={styles.avatarText}>{initialOf(name)}</Text>
    </View>
  );
}

/** Button in one of three looks: `primary` (filled), `secondary` (outlined) or `danger` (red outline). */
export function ActionButton({ label, onPress, kind = 'primary', icon, busy, disabled, style }) {
  const styles = useStyles(getStyles);
  const textStyle = styles[`${kind}Text`];
  return (
    <TouchableOpacity
      style={[styles.button, styles[kind], (busy || disabled) && styles.buttonOff, style]}
      onPress={onPress}
      disabled={busy || disabled}
      activeOpacity={0.8}
      accessibilityRole="button"
    >
      {busy && <ActivityIndicator size="small" color={textStyle.color} />}
      {!busy && icon && <Feather name={icon} size={16} color={textStyle.color} />}
      <Text style={[styles.buttonText, textStyle]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

/** One case in a list. `children` are shown under it, for the buttons of a request. */
export function CaseRow({ item, role, onPress, children }) {
  const styles = useStyles(getStyles);
  const { name } = partnerOf(item, role);
  const visit = describeType(item.type).label === 'Farm visit' ? formatVisitTime(item.appointment_at) : '';
  const unread = item.unread_count || 0;
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.row}>
        <Avatar name={name} />
        <View style={styles.body}>
          <View style={styles.row}>
            <Text style={[styles.name, styles.rowText]} numberOfLines={1}>{name}</Text>
            <Text style={[styles.time, (unread ? styles.rowTextOn : styles.rowTextOff)]}>
              {formatShortTime(item.last_message_at || item.updated_at || item.created_at)}
            </Text>
          </View>
          <Text style={[styles.reason, styles.rowTextOff]} numberOfLines={1}>{item.reason}</Text>
          <View style={[styles.row, styles.footer]}>
            <StatusPill status={item.status} />
            <Text style={[styles.visit, styles.rowTextOff]} numberOfLines={1}>{visit}</Text>
            {unread > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
              </View>
            )}
          </View>
        </View>
      </View>
      {children}
    </TouchableOpacity>
  );
}

/** Loading indicator, error with "Try again", or a message for an empty list. */
export function ListState({ loading, error, onRetry, icon = 'message-square', title, text }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  if (loading) return <ActivityIndicator style={styles.state} size="large" color={colors.primary} />;
  return (
    <View style={styles.state}>
      <Feather name={error ? 'wifi-off' : icon} size={36} color={colors.textMuted} />
      <Text style={[styles.stateTitle, styles.rowText]}>{error ? t(error) : title}</Text>
      {!error && !!text && <Text style={[styles.stateText, styles.rowTextOff]}>{text}</Text>}
      {!!error && <ActionButton kind="secondary" label={t('Try again')} onPress={onRetry} style={styles.retry} />}
    </View>
  );
}
