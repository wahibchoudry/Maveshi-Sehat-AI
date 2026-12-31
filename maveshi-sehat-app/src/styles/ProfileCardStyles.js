import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  card: { ...cardStyle(colors, isDark), padding: 16 },
  top: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderRadius: RADIUS.pill,
    backgroundColor: colors.primaryLight,
  },
  initials: { ...TYPE.section, color: colors.primary },
  details: { flex: 1 },
  name: { ...TYPE.section, color: colors.textPrimary },
  role: { ...TYPE.small, marginTop: 2, color: colors.textMuted },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  verifiedText: { ...TYPE.small, color: colors.primary },
  edit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill, backgroundColor: colors.primaryLight },
  stats: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.borderLight },
});
