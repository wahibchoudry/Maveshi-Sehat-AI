import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  section: { padding: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  line: { marginTop: 10 },
  label: { fontSize: 14, color: colors.textSecondary },
  value: { fontSize: 14, lineHeight: 22, marginTop: 2 },
  scan: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  scanImage: { width: 40, height: 40, borderRadius: RADIUS.control, backgroundColor: colors.cardHover },
  scanText: { flex: 1, marginHorizontal: 12 },
  scanTitle: { fontSize: 14, fontWeight: '600' },
  sectionBox: cardStyle(colors, isDark),
  sectionText: { color: colors.textPrimary },

  aiScanReportText: { color: colors.textSecondary, fontSize: 14 },
});
