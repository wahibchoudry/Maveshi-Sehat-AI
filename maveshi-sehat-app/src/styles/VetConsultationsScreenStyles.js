import { StyleSheet } from 'react-native';

export const getStyles = (colors, isDark) => StyleSheet.create({
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: 16, paddingBottom: 88 },

  action: { flex: 1 },
});
