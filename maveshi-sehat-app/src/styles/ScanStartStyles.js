import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 24 },
  circle: { width: 112, height: 112, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center', marginTop: 24, color: colors.textPrimary },
  text: { fontSize: 14, lineHeight: 23, textAlign: 'center', marginTop: 8, color: colors.textSecondary },
  button: { alignSelf: 'stretch', marginTop: 32 },
  second: { alignSelf: 'stretch', marginTop: 10 },
  plan: { minHeight: 44, justifyContent: 'center', marginTop: 12 },
  link: { fontWeight: '600', color: colors.primary },
  startCircle: { backgroundColor: colors.accentAmberLight },

  lockedCircle: { backgroundColor: colors.primaryLight },
  freeScansLeftText: { color: colors.textSecondary, fontSize: 14 },
});
