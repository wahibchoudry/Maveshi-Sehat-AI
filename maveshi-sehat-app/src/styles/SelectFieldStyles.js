import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { dropdownStyles } from './shared';

export const getStyles = (colors) => StyleSheet.create({
  ...dropdownStyles(colors),
  list: { maxHeight: 280 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: RADIUS.control,
  },
  optionOn: { backgroundColor: colors.primaryLight },
  optionText: { ...TYPE.body, flex: 1, color: colors.textPrimary },
  optionTextOn: { ...TYPE.label, color: colors.primary },
  empty: { ...TYPE.body, padding: 12, color: colors.textSecondary },
  extra: { marginTop: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.border },
});
