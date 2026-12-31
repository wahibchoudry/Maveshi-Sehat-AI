import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';

export const getStyles = () => StyleSheet.create({
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  text: TYPE.small,
});
