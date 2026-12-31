import { RADIUS, TYPE } from '../utils/theme';

/** Style blocks used by several screens. Spread them into StyleSheet.create and override what differs. */

/** White surface on the tinted page. In dark mode a thin border takes the place of the shadow. */
export const cardStyle = (colors, isDark) => ({
  backgroundColor: colors.card,
  borderRadius: RADIUS.card,
  borderWidth: isDark ? 1 : 0,
  borderColor: colors.border,
  shadowColor: '#0F3D2E',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.08,
  shadowRadius: 4,
  elevation: isDark ? 0 : 1,
});

/** Field that opens a panel below it: `field`, `value` and `panel`. */
export const dropdownStyles = (colors) => ({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: RADIUS.control,
    backgroundColor: colors.inputBackground,
  },
  fieldOpen: { borderColor: colors.primary },
  value: { ...TYPE.body, flex: 1, color: colors.inputText },
  placeholder: { color: colors.inputPlaceholder },
  panel: {
    marginTop: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: RADIUS.control,
    backgroundColor: colors.card,
  },
});

/** Main green button and its text. */
export const primaryButtonStyles = (colors) => ({
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: RADIUS.control,
    backgroundColor: colors.primaryFill,
  },
  primaryButtonText: { ...TYPE.label, color: '#FFFFFF' },
});

/** Modal that slides up from the bottom of the screen. */
export const sheetModalStyles = (colors) => ({
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '85%',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 14,
  },
  modalTitle: {
    ...TYPE.section,
    color: colors.textPrimary,
  },
});

/** Page of grouped settings rows: both profile pages. */
export const settingsPageStyles = (colors, isDark) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { padding: 16 },
  groupTitle: { ...TYPE.label, marginTop: 20, marginBottom: 8, marginHorizontal: 4, color: colors.textSecondary },
  group: { ...cardStyle(colors, isDark), paddingHorizontal: 16, paddingVertical: 4 },
  otherSide: { marginTop: 12 },
  adminNote: { ...TYPE.small, color: colors.textMuted },
  logoutButton: {
    ...cardStyle(colors, isDark),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    marginTop: 20,
  },
  logoutText: { ...TYPE.label, color: colors.accentRed },
});

/** Page with a form in a card: sign in, register, verify and reset password. */
export const authFormStyles = (colors, isDark) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: 16 },
  cardContainer: { ...cardStyle(colors, isDark), padding: 20, paddingTop: 12 },
  label: { ...TYPE.label, marginTop: 16, marginBottom: 8, color: colors.textPrimary },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.inputBackground,
  },
  inputIcon: { marginRight: 12 },
  input: { ...TYPE.body, flex: 1, height: 52, color: colors.inputText },
  eyeIcon: { padding: 8 },
  roleContainer: { flexDirection: 'row', gap: 12 },
  roleButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  roleButtonActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  roleText: { ...TYPE.label, color: colors.textSecondary },
  roleTextActive: { color: colors.primary },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    padding: 12,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    borderColor: colors.accentRedBorder,
    backgroundColor: colors.accentRedLight,
  },
  errorText: { ...TYPE.body, flex: 1, color: colors.accentRed },
  primaryButton: { ...primaryButtonStyles(colors).primaryButton, alignSelf: 'stretch', marginTop: 20 },
  primaryButtonText: primaryButtonStyles(colors).primaryButtonText,
});
