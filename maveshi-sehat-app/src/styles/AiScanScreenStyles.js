import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

export const PHOTO_HEIGHT = 300;

export const getStyles = (colors, isDark) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1 },
  content: { flexGrow: 1, padding: 16 },
  photoBox: { height: PHOTO_HEIGHT, borderRadius: RADIUS.control, overflow: 'hidden', backgroundColor: colors.cardHover },
  photo: { width: '100%', height: '100%' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  overlayText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', marginTop: 12 },
  line: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
  remove: {
    position: 'absolute', top: 8, right: 8, width: 44, height: 44, borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center'
  },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },

  overlayBox: { backgroundColor: colors.primaryFill },

  footerColors: { backgroundColor: colors.card, borderTopColor: colors.border },
});
