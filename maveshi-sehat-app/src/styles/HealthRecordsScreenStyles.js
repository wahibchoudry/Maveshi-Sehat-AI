import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS } from '../utils/theme';
import { cardStyle, sheetModalStyles } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    statsCard: { ...cardStyle(colors, isDark), paddingVertical: 16, margin: 16 },
    screen: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      paddingBottom: 110,
    },
    

    recordsListContainer: {
      paddingHorizontal: 18,
    },
    recordCard: {
      flexDirection: 'row',
      ...cardStyle(colors, isDark),
      borderRadius: RADIUS.card,
      padding: 16,
      alignItems: 'center',
      marginBottom: 12,
      minHeight: 80,
    },
    iconContainer: {
      width: 46,
      height: 46,
      borderRadius: RADIUS.control,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 14,
    },
    detailsContainer: {
      flex: 1,
    },
    diseaseTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    animalSub: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 3,
      fontWeight: '500',
    },
    
    badgesRow: {
      flexDirection: 'row',
      marginTop: 8,
      gap: 8,
    },

    rightContainer: {
      alignItems: 'flex-end',
      justifyContent: 'center',
      marginLeft: 8,
    },
    confidenceText: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },

    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
    },
    emptyText: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '600',
    },

    ...sheetModalStyles(colors),
    detailImageWrapper: {
      width: '100%',
      height: 200,
      borderRadius: RADIUS.card,
      overflow: 'hidden',
      marginBottom: 16,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.border,
    },
    detailImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    detailHeaderInfo: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    detailDisease: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    detailTable: {
      backgroundColor: colors.cardElevated,
      borderRadius: RADIUS.card,
      padding: 16,
      marginBottom: 20,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tableRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: 7,
      borderBottomWidth: 0.5,
      borderBottomColor: colors.border,
    },
    tableLabel: {
      fontSize: 14,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    tableVal: {
      fontSize: 14,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    sectionTitleModal: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      marginTop: 14,
      marginBottom: 8,
    },
    detailTextModal: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 22,
    },
    bulletRowModal: {
      flexDirection: 'row',
      marginBottom: 8,
      paddingRight: 10,
      alignItems: 'flex-start',
    },
    bulletDotModal: {
      fontSize: 14,
      color: colors.primary,
      marginRight: 8,
      marginTop: 2,
    },
    bulletTextModal: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 22,
      flex: 1,
    },
    consultVetBtnModal: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryFill,
      borderRadius: RADIUS.control,
      paddingVertical: 14,
      width: '100%',
      marginTop: 10,
      minHeight: 50,
    },
    consultVetBtnTextModal: {
      fontSize: 14,
      color: '#FFFFFF',
      fontWeight: '600',
    },

    safeAreaScroll: { flex: 1, backgroundColor: colors.background },
    searchContainerIcon: { marginRight: 8 },
    recordCardBox: { overflow: 'hidden' },
    iconContainerImage: { width: 44, height: 44, resizeMode: 'cover' },
    needsConfirmationByText: { color: colors.accentAmberText, fontWeight: '600', fontSize: 12, marginTop: 4 },
    rightContainerButton: { padding: 6, marginTop: 6 },
    emptyContainerIcon: { marginBottom: 12 },
    safeAreaBox: { height: 120 },
    modalBgBox: { maxHeight: '85%' },
    modalContainerScroll: { marginBottom: 16 },
    detailHeaderInfoBox: { flex: 1 },
    bulletRowModalText: { marginTop: 4 },
    modalContainerRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
    modalContainerButton: {
      backgroundColor: colors.accentRedLight,
      borderRadius: RADIUS.control,
      paddingHorizontal: 16,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.accentRedBorder,
    },
  });
};

const defaultStyles = getStyles(LIGHT_THEME, false);
export default defaultStyles;
