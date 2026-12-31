import React from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/PillStyles';
import { getToneStyles } from '../../styles/toneStyles';

/** Small coloured label. `tone` is green, amber, red or grey. */
export default function Pill({ label, tone }) {
  const styles = useStyles(getStyles);
  const tones = useStyles(getToneStyles);
  return (
    <View style={[styles.pill, tones.soft[tone]]}>
      <Text style={[styles.text, tones.text[tone]]}>{label}</Text>
    </View>
  );
}
