import { StyleSheet } from 'react-native';

export const getStyles = (colors, isDark) => StyleSheet.create({
  medicine: { marginBottom: 14 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  field: { flex: 1 },
  remove: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
});
