import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  test: {
      fontSize: 14,
      fontWeight: '600',
      borderWidth: 1,
      borderRadius: RADIUS.control,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginTop: 12,
      color: colors.accentAmberText,
      backgroundColor: colors.accentAmberLight,
      borderColor: colors.accentAmberBorder,
    },
  hint: { fontSize: 14, lineHeight: 20, marginTop: 8 },
  error: { fontSize: 14, marginTop: 12, color: colors.accentRed },
  buttons: { gap: 8 },
  message: { alignItems: 'center', paddingVertical: 28 },
  messageTitle: { fontSize: 16, fontWeight: '700', marginTop: 16, textAlign: 'center', color: colors.textPrimary },
  messageText: { fontSize: 14, lineHeight: 22, marginTop: 6, textAlign: 'center' },

  mutedText: { color: colors.textSecondary },
});
