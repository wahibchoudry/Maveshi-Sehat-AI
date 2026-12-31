import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },

  avatar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    backgroundColor: colors.primaryLight,
  },
  avatarLarge: { width: 48, height: 48 },
  avatarText: { ...TYPE.section, color: colors.primary },

  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: RADIUS.control,
    borderWidth: 1,
  },
  buttonOff: { opacity: 0.6 },
  buttonText: { ...TYPE.label, flexShrink: 1 },
  primary: { backgroundColor: colors.primaryFill, borderColor: colors.primaryFill },
  primaryText: { color: '#FFFFFF' },
  secondary: { backgroundColor: colors.card, borderColor: colors.border },
  secondaryText: { color: colors.textPrimary },
  danger: { backgroundColor: colors.card, borderColor: colors.accentRedBorder },
  dangerText: { color: colors.accentRed },

  card: { ...cardStyle(colors, isDark), padding: 14, marginBottom: 12 },
  body: { flex: 1, marginLeft: 12 },
  name: { ...TYPE.label, flex: 1 },
  time: { ...TYPE.small, marginLeft: 8 },
  reason: { ...TYPE.body, marginTop: 2 },
  footer: { marginTop: 8 },
  visit: { ...TYPE.small, flex: 1, marginLeft: 8 },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    backgroundColor: colors.primaryFill,
  },
  badgeText: { ...TYPE.small, fontWeight: '700', color: '#FFFFFF' },

  state: { alignItems: 'center', paddingVertical: 72, paddingHorizontal: 32 },
  stateTitle: { ...TYPE.label, marginTop: 14, textAlign: 'center' },
  stateText: { ...TYPE.body, marginTop: 6, textAlign: 'center' },
  retry: { marginTop: 16 },

  rowText: { color: colors.textPrimary },
  rowTextOn: { color: colors.primary },
  rowTextOff: { color: colors.textSecondary },
});
