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
      paddingBottom: 40, 
      paddingTop: 4 
    },
    notificationCard: { 
      ...cardStyle(colors, isDark), 
      borderRadius: RADIUS.card, 
      padding: 16, 
      marginBottom: 12, 
    },
    unreadCard: { 
      borderLeftWidth: 4, 
      borderLeftColor: colors.primary,
      backgroundColor: colors.card
    },
    cardTopRow: { 
      flexDirection: 'row', 
      alignItems: 'flex-start', 
      marginBottom: 8 
    },
    iconAvatar: {
      width: 40,
      height: 40,
      borderRadius: RADIUS.control,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    cardHeader: { 
      flex: 1 
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    notificationTitle: { 
      flex: 1,
      fontSize: 14, 
      fontWeight: '600', 
      color: colors.textPrimary,
      lineHeight: 20,
      marginRight: 6
    },
    unreadTitle: { 
      fontWeight: '700',
    },
    unreadDot: { 
      width: 7, 
      height: 7, 
      borderRadius: RADIUS.pill, 
      backgroundColor: '#DC2626',
      marginRight: 6
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 4,
    },
    timeText: { 
      fontSize: 12, 
      color: colors.textSecondary, 
      marginLeft: 8 
    },
    deleteBtn: {
      padding: 4,
      marginLeft: 4,
    },
    notificationMessage: { 
      fontSize: 14, 
      color: colors.textSecondary, 
      lineHeight: 20, 
      marginTop: 4,
      marginBottom: 12 
    },
    cardFooter: { 
      flexDirection: 'row', 
      justifyContent: 'space-between', 
      alignItems: 'center', 
      borderTopWidth: 1, 
      borderTopColor: colors.borderLight, 
      paddingTop: 10 
    },
    readStatusText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    actionBtn: { 
      paddingVertical: 4,
      paddingHorizontal: 8,
    },
    actionBtnText: { 
      fontSize: 12, 
      fontWeight: '600' 
    },
    centerContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    emptyContainer: { 
      alignItems: 'center', 
      justifyContent: 'center',
      marginTop: 80,
      paddingHorizontal: 32,
    },
    emptyIconCircle: {
      width: 88,
      height: 88,
      borderRadius: RADIUS.pill,
      backgroundColor: colors.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    emptyTitle: { 
      fontSize: 16, 
      fontWeight: '700', 
      color: colors.textPrimary,
      marginBottom: 6,
    },
    emptyText: { 
      fontSize: 14, 
      color: colors.textSecondary, 
      fontWeight: '500',
      textAlign: 'center',
      lineHeight: 20,
    },

    reviewCaseText: { color: colors.primary },
    safeAreaScroll: { flex: 1, backgroundColor: colors.background },
  });
};

export default getStyles();
