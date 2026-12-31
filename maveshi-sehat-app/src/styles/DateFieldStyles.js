import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { dropdownStyles } from './shared';

export const getStyles = (colors) => StyleSheet.create({
  ...dropdownStyles(colors),
  head: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  arrowOff: { opacity: 0.3 },
  month: { ...TYPE.label, flex: 1, textAlign: 'center', color: colors.textPrimary },
  week: { flexDirection: 'row' },
  weekday: { ...TYPE.small, flex: 1, textAlign: 'center', paddingVertical: 4, color: colors.textSecondary },
  // Every cell has the border, also the empty ones, so that the columns stay in line
  cell: { flex: 1, height: 42, margin: 1, borderWidth: 1, borderColor: 'transparent' },
  day: { alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.control },
  dayToday: { borderColor: colors.primary },
  dayOn: { backgroundColor: colors.primaryFill, borderColor: colors.primaryFill },
  dayText: { ...TYPE.body, color: colors.textPrimary },
  dayTextOff: { ...TYPE.body, color: colors.textMuted, opacity: 0.5 },
  dayTextOn: { ...TYPE.label, color: '#FFFFFF' },
});
