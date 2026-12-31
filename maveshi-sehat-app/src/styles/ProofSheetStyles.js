import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  account: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderRadius: RADIUS.control,
      padding: 14,
      marginTop: 12,
      backgroundColor: colors.cardElevated,
      borderColor: colors.border,
    },
  accountText: { flex: 1 },
  number: { fontSize: 16, fontWeight: '700', marginVertical: 2, color: colors.textPrimary },

  sendTheMoneyText: { color: colors.textSecondary, fontSize: 14 },

  error: { color: colors.accentRed, fontSize: 14 },
});
