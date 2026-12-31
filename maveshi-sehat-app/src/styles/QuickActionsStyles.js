import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  card: { ...cardStyle(colors, isDark), padding: 16, marginBottom: 16 },
  title: { ...TYPE.section, color: colors.textPrimary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  action: { width: '33.33%', alignItems: 'center', paddingVertical: 10 },
  icon: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderRadius: RADIUS.card,
    backgroundColor: colors.primaryLight,
  },
  label: { ...TYPE.small, textAlign: 'center', color: colors.textPrimary },
});
