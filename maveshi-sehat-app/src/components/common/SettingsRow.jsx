import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from './Text';
import DirectionIcon from './DirectionIcon';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/SettingsRowStyles';

/** One line of a settings card. `right` replaces the arrow, `last` leaves out the line below. */
export default function SettingsRow({ icon, title, value, onPress, right, last = false }) {
  const { colors } = useTheme();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const Row = onPress ? TouchableOpacity : View;
  return (
    <Row style={[styles.row, !last && styles.divider]} onPress={onPress}>
      <View style={styles.iconBox}>
        <Feather name={icon} size={18} color={colors.primary} />
      </View>
      <View style={styles.details}>
        <Text style={styles.title}>{title}</Text>
        {!!value && <Text style={styles.value}>{value}</Text>}
      </View>
      {right || <DirectionIcon name="chevron-right" size={18} color={colors.textMuted} />}
    </Row>
  );
}
