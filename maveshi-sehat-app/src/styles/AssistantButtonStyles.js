import { StyleSheet } from 'react-native';
import { RADIUS } from '../utils/theme';

/** The bottom menu without the phone's own navigation bar, and a gap above it. */
export const NAV_HEIGHT = 72;

export const getStyles = (colors) => StyleSheet.create({
  corner: { position: 'absolute', right: 16, bottom: 0 },
  button: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.card, // Keeps it apart from green cards below it
    borderRadius: RADIUS.pill,
    backgroundColor: colors.primaryFill,
    elevation: 6,
    shadowColor: '#0F3D2E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
});
