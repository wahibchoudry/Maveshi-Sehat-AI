import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  card: { padding: 20, marginBottom: 16, borderRadius: RADIUS.card, backgroundColor: colors.primaryFill },
  top: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, marginRight: 16 },
  title: { ...TYPE.title, color: '#FFFFFF' },
  subtitle: { ...TYPE.body, marginTop: 4, color: '#D1FAE5' },
  icon: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 16,
    borderRadius: RADIUS.control,
    backgroundColor: '#FFFFFF',
  },
  buttonText: { ...TYPE.label, color: '#047857' },
});
