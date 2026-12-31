import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from '../common/Text';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/WorkTilesStyles';
import { getToneStyles } from '../../styles/toneStyles';

/** Coloured boxes with a number each: `tiles` is a list of { label, value, icon, tone, onPress }. */
export default function WorkTiles({ tiles }) {
  const styles = useStyles(getStyles);
  const tones = useStyles(getToneStyles);
  return (
    <View style={styles.row}>
      {tiles.map(({ label, value, icon, tone, onPress }) => (
        <TouchableOpacity
          key={label}
          style={[styles.tile, tones.soft[tone]]}
          onPress={onPress}
          accessibilityRole="button"
        >
          <View style={styles.top}>
            <Feather name={icon} size={20} style={tones.text[tone]} />
            <Text style={[styles.value, tones.text[tone]]}>{value}</Text>
          </View>
          <Text style={styles.label}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
