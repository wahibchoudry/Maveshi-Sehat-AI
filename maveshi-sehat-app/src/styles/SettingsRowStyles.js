import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingVertical: 10 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.control,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    backgroundColor: colors.primaryLight,
  },
  details: { flex: 1 },
  title: { ...TYPE.label, color: colors.textPrimary },
  value: { ...TYPE.small, marginTop: 2, color: colors.textMuted },
});
