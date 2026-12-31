import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/StatsRowStyles';

/** Key numbers side by side: `items` is a list of { label, value }. `onGreen` is for the green main card. */
export default function StatsRow({ items, onGreen = false }) {
  const { colors } = useTheme();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      {items.map(({ label, value }, index) => (
        <View key={label} style={[styles.item, index > 0 && styles.divided, index > 0 && onGreen && styles.dividedOnGreen]}>
          <Text style={[styles.value, onGreen && styles.valueOnGreen]}>{value}</Text>
          <Text style={[styles.label, onGreen && styles.labelOnGreen]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}
