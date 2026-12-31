import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  const card = { ...cardStyle(colors, isDark), padding: 16, marginBottom: 16 };
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    scrollContent: { paddingTop: 4, paddingHorizontal: 16, paddingBottom: 72 },

    userName: { ...TYPE.section, marginTop: 2, color: colors.textPrimary },

    card,
    sectionTitle: { ...TYPE.section, color: colors.textPrimary },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    viewAll: { ...TYPE.label, paddingVertical: 8, color: colors.primary },

    weatherCard: { ...card, flexDirection: 'row', alignItems: 'center' },
    weatherIcon: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
      borderRadius: RADIUS.control,
      backgroundColor: colors.accentAmberLight,
    },
    weatherText: { flex: 1 },
    weatherTitle: { ...TYPE.label, color: colors.textPrimary },
    weatherSubtitle: { ...TYPE.small, marginTop: 2, color: colors.textMuted },

    scanItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
    scanItemDivided: { borderTopWidth: 1, borderTopColor: colors.borderLight },
    scanThumb: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
      borderRadius: RADIUS.control,
      overflow: 'hidden',
      backgroundColor: colors.surfaceAlt,
    },
    scanImage: { width: 48, height: 48 },
    scanDetails: { flex: 1, marginRight: 8 },
    scanName: { ...TYPE.label, color: colors.textPrimary },
    scanTime: { ...TYPE.small, marginTop: 2, color: colors.textMuted },
    status: { ...TYPE.small, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, overflow: 'hidden' },
    statusActive: { color: colors.accentRed, backgroundColor: colors.accentRedLight },
    statusWaiting: { color: colors.accentAmberText, backgroundColor: colors.accentAmberLight },
    statusOther: { color: colors.textSecondary, backgroundColor: colors.surfaceAlt },
    statusHealthy: { color: colors.primary, backgroundColor: colors.primaryLight },

    placeholder: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 24 },
    placeholderText: { ...TYPE.body, color: colors.textMuted },
  });
};
