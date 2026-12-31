import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS, TYPE } from '../utils/theme';
import { cardStyle, primaryButtonStyles } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  const pill = {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  };
  const imageBadge = { position: 'absolute', top: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.pill };
  const buttons = primaryButtonStyles(colors);
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },

    headerButtons: { flexDirection: 'row' },

    category: pill,

    summary: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingBottom: 12 },
    summaryText: { ...TYPE.small, flex: 1, color: colors.textSecondary },
    summaryCount: { ...TYPE.small, color: colors.textSecondary },

    list: { flex: 1 },
    listContent: { paddingBottom: 16 },
    gridRow: { gap: 12, paddingHorizontal: 16, marginBottom: 12 },
    card: { ...cardStyle(colors, isDark), flex: 1, maxWidth: '48.5%', overflow: 'hidden' },
    image: { width: '100%', height: 112, resizeMode: 'cover', backgroundColor: colors.surfaceAlt },
    prescriptionBadge: { ...imageBadge, left: 8, backgroundColor: '#B91C1C' },
    otcBadge: { ...imageBadge, left: 8, backgroundColor: '#047857' },
    formBadge: { ...imageBadge, right: 8, backgroundColor: 'rgba(15, 23, 42, 0.75)' },
    badgeText: { ...TYPE.small, color: '#FFFFFF' },
    details: { flex: 1, padding: 12 },
    name: { ...TYPE.label, color: colors.textPrimary },
    meta: { ...TYPE.small, marginTop: 2, color: colors.textMuted },
    priceBlock: { marginTop: 'auto', paddingTop: 8 },
    price: { ...TYPE.section, color: colors.textPrimary },
    stock: { ...TYPE.small, marginTop: 2 },
    stockIn: { color: colors.primary },
    stockLow: { color: colors.accentAmberText },
    stockOut: { color: colors.accentRed },

    addButton: { ...buttons.primaryButton, minHeight: 44, marginTop: 10, paddingHorizontal: 8 },
    addButtonInCart: { backgroundColor: colors.primaryLight },
    addButtonDisabled: { backgroundColor: colors.surfaceAlt },
    addText: buttons.primaryButtonText,
    addTextInCart: { ...TYPE.label, color: colors.primary },
    addTextDisabled: { ...TYPE.label, color: colors.textMuted },

    placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 32 },
    placeholderTitle: { ...TYPE.section, color: colors.textPrimary },
    placeholderText: { ...TYPE.body, textAlign: 'center', color: colors.textSecondary },
  });
};
