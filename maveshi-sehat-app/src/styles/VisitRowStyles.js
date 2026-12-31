import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  card: { ...cardStyle(colors, isDark), flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 12 },
  date: {
    width: 52,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.control,
    backgroundColor: colors.accentAmberLight,
  },
  day: { ...TYPE.number, color: colors.accentAmberText },
  month: { ...TYPE.small, color: colors.accentAmberText },
  text: { flex: 1, marginHorizontal: 12 },
  name: { ...TYPE.label, color: colors.textPrimary },
  detail: { ...TYPE.body, marginTop: 2, color: colors.textSecondary },
  call: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    backgroundColor: colors.primaryLight,
  },
});
