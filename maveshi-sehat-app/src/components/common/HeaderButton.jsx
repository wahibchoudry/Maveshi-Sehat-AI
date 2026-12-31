import React from 'react';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from './Text';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/HeaderButtonStyles';

/** Button on the right of a ScreenHeader: an icon, or its label with `showLabel`. `count` adds a red badge. */
export default function HeaderButton({ icon, label, onPress, count = 0, showLabel = false, disabled = false, busy = false }) {
  const { colors } = useTheme();
  const styles = useStyles(getStyles);
  const content = showLabel
    ? <Text style={styles.label}>{label}</Text>
    : <Feather name={icon} size={22} color={colors.headerText} />;
  return (
    <TouchableOpacity
      style={[styles.button, showLabel && styles.withLabel, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={label}
    >
      {busy ? <ActivityIndicator size="small" color={colors.headerText} /> : content}
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}
