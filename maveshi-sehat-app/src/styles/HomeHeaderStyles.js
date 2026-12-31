import { Platform, StatusBar, StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 0) + 8 : 16,
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
  text: { flex: 1 },
  greeting: { ...TYPE.body, color: colors.textSecondary },
  name: { ...TYPE.section, marginTop: 2, color: colors.textPrimary },
  bell: { ...cardStyle(colors, isDark), width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    backgroundColor: '#DC2626',
  },
  badgeText: { ...TYPE.small, fontWeight: '700', color: '#FFFFFF' },
});
