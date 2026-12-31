import { StyleSheet } from 'react-native';

export const getStyles = (colors, isDark) => StyleSheet.create({
  grow: { flex: 1 },
  content: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { fontSize: 14, marginBottom: 2 },
  plan: { fontSize: 16, fontWeight: '700' },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 8, marginBottom: 12 },
  note: { fontSize: 14, lineHeight: 21, marginBottom: 12 },
  price: { fontSize: 24, fontWeight: '700', marginTop: 6 },
  period: { fontSize: 14, fontWeight: '400' },
  features: { marginTop: 12, gap: 10 },
  feature: { flexDirection: 'row', gap: 10 },
  featureText: { flex: 1, fontSize: 14, lineHeight: 21 },
  text: { fontSize: 14, lineHeight: 21, marginTop: 8 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14, backgroundColor: colors.cardHover },
  bar: { height: '100%', borderRadius: 4 },
  pay: { marginTop: 16 },
  lifetime: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 48, gap: 4 },
  lifetimeText: { fontSize: 14, fontWeight: '600' },
  mutedText: { color: colors.textSecondary },
  mainText: { color: colors.textPrimary },

  barFull: { backgroundColor: colors.accentRed },
  barFill: { backgroundColor: colors.primaryFill },
  recommendedPlan: { borderColor: colors.primary, borderWidth: 2 },
  screen: { backgroundColor: colors.background },
});
