import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const getStyles = (colors, isDark) => StyleSheet.create({
  preview: { marginBottom: 14, position: 'relative' },
  previewImage: { width: '100%', height: 140, borderRadius: RADIUS.control },
  removeButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: RADIUS.control,
    padding: 5,
  },
  sourceButton: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    paddingVertical: 10,
    borderRadius: RADIUS.control,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  sourceIcon: { marginBottom: 2 },
  sourceText: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
  sourceRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
});
