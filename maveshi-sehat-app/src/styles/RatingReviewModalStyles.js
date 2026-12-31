import { StyleSheet } from 'react-native';

export const getStyles = (colors, isDark) => StyleSheet.create({
  stars: { flexDirection: 'row', justifyContent: 'center', marginTop: 16 },
  star: { padding: 6 },
});
