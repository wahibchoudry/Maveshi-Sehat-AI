import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10 },
  previewImage: { width: 56, height: 56, borderRadius: RADIUS.control },
  tools: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  tool: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 1,
      borderRadius: RADIUS.control,
      paddingHorizontal: 12,
      minHeight: 40,
      borderColor: colors.border,
    },
  toolText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  row: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 8, paddingTop: 8 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: {
      flex: 1,
      minHeight: 44,
      maxHeight: 110,
      borderWidth: 1,
      borderRadius: RADIUS.control,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 14,
      backgroundColor: colors.inputBackground,
      borderColor: colors.inputBorder,
      color: colors.inputText,
    },
  send: { width: 44, height: 44, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  bar: { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },

  sendButtonOn: { backgroundColor: colors.primaryFill },
  sendButtonOff: { backgroundColor: colors.cardHover },
});
