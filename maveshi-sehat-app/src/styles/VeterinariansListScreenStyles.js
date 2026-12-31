import { StyleSheet } from 'react-native';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  card: { ...cardStyle(colors, isDark), padding: 14, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  info: { flex: 1, marginHorizontal: 12 },
  name: { fontSize: 14, fontWeight: '600' },
  detail: { fontSize: 14, marginTop: 2 },
  rating: { flexDirection: 'row', alignItems: 'center' },
  ratingText: { fontSize: 14, fontWeight: '600', marginLeft: 4 },
  button: { marginTop: 14 },
  note: { fontSize: 14, marginBottom: 8 },
  scan: { marginBottom: 12 },

  mainText: { color: colors.textPrimary },
  mutedText: { color: colors.textSecondary },
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: 16 },
});
