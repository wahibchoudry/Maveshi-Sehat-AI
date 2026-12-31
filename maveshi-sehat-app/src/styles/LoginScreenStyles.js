import { StyleSheet } from 'react-native';
import { LIGHT_THEME } from '../utils/theme';
import { authFormStyles } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    ...authFormStyles(colors, isDark),
    forgotPassword: {
      color: colors.primary,
      fontSize: 14,
      marginTop: 16,
      marginBottom: 28,
      fontWeight: '600',
    },
    registerContainer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 14,
      marginBottom: 16,
    },
    registerText: {
      color: colors.textSecondary,
      fontSize: 14,
    },
    registerLink: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '600',
    },

    loggingInButton: { opacity: 0.7 },
  });
};

const defaultStyles = getStyles(LIGHT_THEME, false);
export default defaultStyles;
