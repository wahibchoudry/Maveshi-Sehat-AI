import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  card: { ...cardStyle(colors, isDark), padding: 16, marginBottom: 12 },
  plain: { paddingTop: 12, marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 },
  titles: { flex: 1, marginRight: 10 },
  name: { ...TYPE.section, color: colors.textPrimary },
  animal: { ...TYPE.body, marginTop: 2, color: colors.textSecondary },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  lineText: { ...TYPE.body, flex: 1, color: colors.textPrimary },
  notes: {
    ...TYPE.body,
    lineHeight: 20,
    marginTop: 12,
    padding: 12,
    borderRadius: RADIUS.control,
    color: colors.textPrimary,
    backgroundColor: colors.surfaceAlt,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  remove: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.accentRedBorder,
    borderRadius: RADIUS.control,
  },
});
