import { StyleSheet } from 'react-native';

export const getStyles = (colors, isDark) => StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center' },
  personText: { flex: 1, marginHorizontal: 12 },
  name: { fontSize: 16, fontWeight: '700' },
  hint: { fontSize: 14, lineHeight: 20, marginTop: 14, color: colors.textSecondary },
  phone: { marginTop: 14 },
  reason: { fontSize: 14, lineHeight: 22, marginTop: 4 },
  scan: { marginBottom: 12 },
  actions: { gap: 10 },
  history: { marginTop: 20 },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 28, marginBottom: 10 },
  caseDetailsBox: { flex: 1, backgroundColor: colors.background },
  pageContent: { padding: 16 },
  mainText: { color: colors.textPrimary },
  personDetail: { color: colors.textSecondary, fontSize: 14 },
});
