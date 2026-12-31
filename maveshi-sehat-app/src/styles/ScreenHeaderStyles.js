import { Platform, StatusBar, StyleSheet } from 'react-native';
import { TYPE } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  header: {
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 0) + 6 : 10,
    paddingHorizontal: 8,
    paddingBottom: 8,
    backgroundColor: colors.headerBackground,
    borderBottomWidth: isDark ? 1 : 0,
    borderBottomColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { ...TYPE.title, flex: 1, color: colors.headerText },
  titleAlone: { marginLeft: 8 },
});
