import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  bar: { flexGrow: 0, flexShrink: 0 }, // Keeps its height above a long list
  content: { gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  tab: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  tabActive: { borderColor: colors.primaryFill, backgroundColor: colors.primaryFill },
  text: { ...TYPE.label, color: colors.textSecondary },
  textActive: { color: '#FFFFFF' },
});
