import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    listContainer: { padding: 16, paddingBottom: 100 },
    card: { 
      ...cardStyle(colors, isDark), 
      borderRadius: RADIUS.card, 
      padding: 16, 
      marginBottom: 14, 
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    iconBox: {
      width: 46,
      height: 46,
      borderRadius: RADIUS.control,
      backgroundColor: colors.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flex: 1 },
    diseaseName: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, flex: 1 },
    infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, justifyContent: 'space-between' },
    infoText: { fontSize: 14, color: colors.textSecondary, fontWeight: '500' },
    dotSeparator: { width: 4, height: 4, borderRadius: RADIUS.pill, backgroundColor: colors.border, marginHorizontal: 8 },
    dateText: { fontSize: 12, color: colors.textSecondary },
    modelTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primaryLight, paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.pill },
    modelTagText: { fontSize: 12, color: colors.primary, fontWeight: '600' },
    confidenceSection: { marginBottom: 16, marginTop: 6 },
    confidenceHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    confidenceLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },
    confidenceValue: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
    progressBarBg: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
    progressBarFill: { height: '100%', borderRadius: 3 },
    cardFooter: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, alignItems: 'center' },
    viewFullText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
    emptyContainer: { alignItems: 'center', marginTop: 60 },
    emptyText: { marginTop: 16, fontSize: 14, color: colors.textSecondary, fontWeight: '600' },

    cardHeaderBox: { flex: 1, marginRight: 8 },
    infoIcon: { marginRight: 4 },
    safeAreaBox: { marginTop: 40 },
    noAiHealthScroll: { flex: 1, backgroundColor: colors.background },
  });
};

export default getStyles();
