import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    unreadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
    unreadText: { ...TYPE.small, color: colors.textSecondary },
    markRead: { minHeight: 40, justifyContent: 'center' },
    markReadText: { ...TYPE.label, color: colors.primary },
    screen: { flex: 1, backgroundColor: colors.background },
    listContainer: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 28,
    },
    card: {
      ...cardStyle(colors, isDark),
      padding: 16,
      marginBottom: 12,
    },
    cardUnread: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    iconWrapper: {
      width: 40,
      height: 40,
      borderRadius: RADIUS.control,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    cardMeta: {
      flex: 1,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    cardTime: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '500',
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: RADIUS.pill,
      backgroundColor: colors.primaryFill,
      marginLeft: 6,
    },
    cardMessage: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      marginBottom: 12,
      fontWeight: '400',
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
      paddingTop: 10,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: RADIUS.control,
      backgroundColor: colors.primaryLight,
    },
    actionBtnText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      marginRight: 4,
    },
    deleteBtn: {
      padding: 6,
      borderRadius: RADIUS.control,
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
      paddingHorizontal: 20,
    },
    emptyIconCircle: {
      width: 84,
      height: 84,
      borderRadius: RADIUS.pill,
      backgroundColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 18,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    emptySubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
      maxWidth: 260,
    },
  });
};
