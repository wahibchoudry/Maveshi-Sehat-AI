import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS } from '../utils/theme';
import { settingsPageStyles } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    ...settingsPageStyles(colors, isDark),
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    modalContent: { 
      backgroundColor: colors.card, 
      borderTopLeftRadius: 28, 
      borderTopRightRadius: 28, 
      padding: 24, 
      minHeight: 300,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
    modalTitle: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
    modalCloseBtn: { padding: 4, minWidth: 36, minHeight: 36, justifyContent: 'center', alignItems: 'center' },
    inputGroup: { marginBottom: 20 },
    inputLabel: { fontSize: 14, color: colors.textSecondary, marginBottom: 8, fontWeight: '600' },
    input: { backgroundColor: colors.inputBackground, borderRadius: RADIUS.control, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, color: colors.inputText, borderWidth: 1, borderColor: colors.inputBorder },
    saveBtn: { backgroundColor: colors.primaryFill, borderRadius: RADIUS.control, paddingVertical: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
    langOption: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 16,
      paddingHorizontal: 16,
      borderRadius: RADIUS.control,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
      backgroundColor: colors.surfaceAlt,
      minHeight: 52,
    },
    langOptionSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight
    },
    langOptionText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary
    },
    langOptionTextSelected: {
      color: colors.primary,
      fontWeight: '700'
    },

    // Support Modals and Details
    modalBg: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'flex-end',
    },
    modalContainer: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      padding: 24,
      maxHeight: '88%',
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    infoModalTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    infoModalIcon: { backgroundColor: colors.primaryLight,
      width: 36,
      height: 36,
      borderRadius: RADIUS.control,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    infoModalContent: {
      paddingBottom: 24,
    },
    infoModalIntro: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      marginBottom: 14,
    },
    infoModalHeading: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
      marginTop: 16,
      marginBottom: 8,
    },
    infoModalText: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      marginBottom: 8,
    },
    infoModalNotice: {
      flexDirection: 'row',
      backgroundColor: colors.primaryLight,
      borderRadius: RADIUS.control,
      padding: 12,
      marginTop: 14,
      alignItems: 'center',
    },
    infoModalNoticeText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 12,
      lineHeight: 18,
      marginLeft: 8,
    },
    faqItem: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADIUS.control,
      marginBottom: 10,
      overflow: 'hidden',
      backgroundColor: colors.surfaceAlt,
    },
    faqQuestion: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 14,
    },
    faqQuestionText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
      paddingRight: 8,
    },
    faqAnswer: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 19,
      paddingHorizontal: 14,
      paddingBottom: 14,
    },
    supportAction: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADIUS.control,
      padding: 13,
      marginTop: 10,
      backgroundColor: colors.card,
    },
    supportActionDetails: {
      flex: 1,
      marginLeft: 12,
    },
    supportActionTitle: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
    },
    supportActionSubtitle: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 3,
    },

    safeAreaScroll: { flex: 1, backgroundColor: colors.background },
    modeDetails: { flex: 1, paddingRight: 8 },
    modeDescription: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    emergencyAction: {
      borderColor: colors.accentRedBorder,
      backgroundColor: colors.accentRedLight,
    },
    emergencyActionText: { color: colors.accentRed },
    infoCardBody: { padding: 14 },
    officeHoursTitle: { fontSize: 12, fontWeight: '600', color: colors.textPrimary, marginBottom: 4 },
    officeHoursValue: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
    infoDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
    safeAreaBox: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  });
};

export default getStyles();
