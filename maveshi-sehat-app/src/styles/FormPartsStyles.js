import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: RADIUS.control, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14 },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  error: { fontSize: 14, marginTop: 6, color: colors.accentRed },
  wrapped: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stacked: { gap: 8 },
  choice: { minHeight: 44, borderWidth: 1, borderRadius: RADIUS.control, paddingHorizontal: 14, justifyContent: 'center' },
  choiceText: { fontSize: 14, fontWeight: '600' },
  fieldLabelText: { color: colors.textPrimary },
  textFieldInput: { backgroundColor: colors.inputBackground, color: colors.inputText },
  textFieldInputOn: { borderColor: colors.accentRed },
  textFieldInputOff: { borderColor: colors.inputBorder },

  stackedButtonOn: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  stackedButtonOff: { borderColor: colors.border, backgroundColor: colors.card },
  choiceTextOn: { color: colors.primary },
});
