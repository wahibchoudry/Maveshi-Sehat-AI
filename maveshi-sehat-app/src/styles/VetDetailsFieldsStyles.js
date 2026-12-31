import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { authFormStyles } from './shared';

export const getStyles = (colors, isDark) => {
  const { label, inputContainer, inputIcon, input } = authFormStyles(colors, isDark);
  return StyleSheet.create({
    label,
    inputContainer,
    inputIcon,
    input,
    notice: {
      padding: 12,
      marginTop: 16,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: RADIUS.control,
      backgroundColor: colors.primaryLight,
    },
    noticeTitle: { ...TYPE.label, marginBottom: 4, color: colors.primary },
    noticeText: { ...TYPE.small, lineHeight: 18, color: colors.textPrimary },
    document: { justifyContent: 'center', gap: 8, borderStyle: 'dashed', borderColor: colors.primaryBorder, backgroundColor: colors.primaryLight },
    documentDone: { borderStyle: 'solid', borderColor: colors.primary },
    documentText: { ...TYPE.label, color: colors.primary },
    sources: { gap: 12, paddingBottom: 8 },
  });
};
