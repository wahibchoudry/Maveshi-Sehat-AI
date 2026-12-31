import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  photo: { width: '100%', height: 200, borderRadius: RADIUS.control, marginBottom: 12, backgroundColor: colors.cardHover },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  title: { fontSize: 20, fontWeight: '700', marginTop: 10 },
  first: { marginTop: 0 },
  text: { fontSize: 14, lineHeight: 23, marginTop: 6 },
  animal: { fontSize: 14, marginTop: 4 },
  note: { fontSize: 14, lineHeight: 20, marginTop: 10 },
  step: { flexDirection: 'row', marginTop: 12 },
  number: { width: 22, fontSize: 16, lineHeight: 23, fontWeight: '700', color: colors.primary },
  listIcon: { width: 22, marginTop: 3 },
  stepText: { flex: 1, fontSize: 14, lineHeight: 23 },
  details: { paddingVertical: 4 },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  toggleText: { flex: 1, fontSize: 14, fontWeight: '600' },
  lines: { paddingBottom: 12 },

  mainText: { color: colors.textPrimary },
  mutedText: { color: colors.textSecondary },
  warningText: { color: colors.accentAmberText },
});
