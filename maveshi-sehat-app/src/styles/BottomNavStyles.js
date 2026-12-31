import { StyleSheet } from 'react-native';
import { TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingTop: 8,
    backgroundColor: colors.navBackground,
    borderTopWidth: 1,
    borderTopColor: colors.navBorder,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  label: { ...TYPE.small, marginTop: 3, color: colors.navInactive },
  labelActive: { fontWeight: '700', color: colors.navActive },
});
