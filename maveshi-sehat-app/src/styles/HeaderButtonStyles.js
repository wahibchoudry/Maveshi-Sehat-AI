import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  button: { minWidth: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  withLabel: { paddingHorizontal: 12 },
  disabled: { opacity: 0.4 },
  label: { ...TYPE.label, color: colors.headerText },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    backgroundColor: '#DC2626',
  },
  badgeText: { ...TYPE.small, lineHeight: 16, fontWeight: '700', color: '#FFFFFF' },
});
