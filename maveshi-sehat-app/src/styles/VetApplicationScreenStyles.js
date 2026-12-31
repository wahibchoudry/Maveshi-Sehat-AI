import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { authFormStyles, cardStyle } from './shared';

export const getStyles = (colors, isDark) => {
  const { screen, fill, errorContainer, errorText } = authFormStyles(colors, isDark);
  return StyleSheet.create({
    screen,
    fill,
    errorContainer,
    errorText,
    content: { flexGrow: 1, gap: 12, padding: 16 },
    card: { ...cardStyle(colors, isDark), padding: 16 },
    statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardTitle: { ...TYPE.section, flexShrink: 1, color: colors.textPrimary },
    text: { ...TYPE.body, lineHeight: 21, marginTop: 6, color: colors.textSecondary },
    message: { padding: 12, marginTop: 12, borderRadius: RADIUS.control, backgroundColor: colors.surfaceAlt },
    messageTitle: { ...TYPE.label, color: colors.textPrimary },
    send: { marginTop: 20 },
  });
};
