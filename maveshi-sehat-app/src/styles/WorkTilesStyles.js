import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  tile: { flex: 1, minHeight: 88, justifyContent: 'space-between', padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.card },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { ...TYPE.number },
  label: { ...TYPE.small, marginTop: 8, color: colors.textPrimary },
});
