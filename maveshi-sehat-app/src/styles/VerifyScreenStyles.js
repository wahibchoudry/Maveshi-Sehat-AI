import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS } from '../utils/theme';
import { authFormStyles, cardStyle } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    ...authFormStyles(colors, isDark),
    cardContainer: { ...cardStyle(colors, isDark), alignItems: 'center', padding: 20 },
    iconContainer: {
      width: 64,
      height: 64,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
      borderRadius: RADIUS.pill,
      backgroundColor: colors.primaryLight,
    },
    instructionText: { fontSize: 14, color: colors.textSecondary, marginBottom: 4 },
    phoneNumber: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 28 },
    otpContainer: {
      direction: 'ltr', // A code is read from the left in Urdu too
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 14,
      marginBottom: 28,
      width: '100%',
    },
    otpInput: {
      width: 58,
      height: 62,
      backgroundColor: colors.inputBackground,
      borderWidth: 2,
      borderColor: colors.inputBorder,
      borderRadius: RADIUS.control,
      fontSize: 28,
      fontWeight: '700',
      color: colors.inputText,
      textAlign: 'center',
    },
    timerText: { fontSize: 14, color: colors.textSecondary, marginBottom: 8 },
    timerHighlight: { color: colors.primary, fontWeight: '700' },
    resendLink: { color: colors.primary, fontSize: 14, fontWeight: '600', marginBottom: 28 },

    pleaseCheckYourRow: {
      backgroundColor: colors.primaryLight,
      borderRadius: RADIUS.control,
      padding: 12,
      marginVertical: 12,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      flexDirection: 'row',
      alignItems: 'center',
    },
    cardContainerIcon: { marginRight: 10 },
    pleaseCheckYourText: { flex: 1, fontSize: 14, color: colors.primary, lineHeight: 20 },
    sendingCodeButton: { marginBottom: 24, paddingVertical: 4 },
    verifyContinueButton: { opacity: 0.7 },
  });
};

export default getStyles();
