import { StyleSheet } from 'react-native';
import { TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  item: { flex: 1, alignItems: 'center' },
  divided: { borderLeftWidth: 1, borderLeftColor: colors.border },
  value: { ...TYPE.number, color: colors.textPrimary },
  label: { ...TYPE.small, marginTop: 2, color: colors.textMuted },
  dividedOnGreen: { borderLeftColor: 'rgba(255, 255, 255, 0.2)' },
  valueOnGreen: { color: '#FFFFFF' },
  labelOnGreen: { color: '#D1FAE5' },
});
