import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  image: { width: '100%', height: 180, borderRadius: RADIUS.control, marginTop: 12, backgroundColor: colors.cardHover },
});
