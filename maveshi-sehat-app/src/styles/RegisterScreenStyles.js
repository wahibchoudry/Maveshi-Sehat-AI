import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS } from '../utils/theme';
import { authFormStyles, cardStyle } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    ...authFormStyles(colors, isDark),
    loginContainer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      flexWrap: 'wrap',
      marginTop: 8,
      marginBottom: 20,
    },
    loginText: {
      color: colors.textSecondary,
      fontSize: 14,
      textAlign: 'center',
    },
    loginLink: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '600',
      textAlign: 'center',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.6)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalContent: {
      ...cardStyle(colors, isDark),
      width: '90%',
      maxHeight: '65%',
      padding: 22,
      elevation: 10,
      shadowColor: '#000',
      shadowOpacity: isDark ? 0.4 : 0.2,
      shadowRadius: 12,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '700',
      marginBottom: 16,
      textAlign: 'center',
      color: colors.textPrimary,
    },
    modalItem: {
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    modalItemText: {
      fontSize: 14,
      color: colors.textPrimary,
      textAlign: 'center',
      fontWeight: '600',
    },
    modalCloseBtn: {
      marginTop: 16,
      paddingVertical: 14,
      backgroundColor: colors.surfaceAlt,
      borderRadius: RADIUS.control,
      alignItems: 'center',
    },
    modalCloseText: {
      color: colors.textPrimary,
      fontWeight: '700',
    },

    selectDistrictText: { height: 'auto', paddingTop: 0 },
    selectDistrictTextOn: { color: colors.inputText },
    selectDistrictTextOff: { color: colors.inputPlaceholder },
    creatingAccountButton: { opacity: 0.7 },
    modalItemTextSelected: { color: colors.primary, fontWeight: '700' },
  });
};

export default getStyles();
