import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    marginTop: 4,
    marginBottom: 8,
    marginHorizontal: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.control,
    backgroundColor: colors.inputBackground,
  },
  input: { ...TYPE.body, flex: 1, height: '100%', paddingVertical: 0, color: colors.inputText },
  clear: { width: 32, height: 48, alignItems: 'center', justifyContent: 'center' },
});
