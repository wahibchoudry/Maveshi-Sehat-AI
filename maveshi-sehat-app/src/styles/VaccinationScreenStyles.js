import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: 16, paddingBottom: 110 },
  action: { flex: 1 },

  guide: {
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: RADIUS.card,
    backgroundColor: colors.primaryLight,
  },
  guideHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  guideTitle: { ...TYPE.label, flex: 1, color: colors.primary },
  season: { flexDirection: 'row', marginTop: 10 },
  period: { ...TYPE.label, width: 96, color: colors.primary },
  seasonText: { ...TYPE.body, flex: 1, color: colors.textPrimary },
});
