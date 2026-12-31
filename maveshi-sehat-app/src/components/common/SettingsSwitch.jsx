import React from 'react';
import { Switch } from 'react-native';
import { useTheme } from '../../utils/themeContext';

/** The on/off switch at the end of a SettingsRow. */
export default function SettingsSwitch(props) {
  const { colors, isDark } = useTheme();
  return (
    <Switch
      trackColor={{ false: isDark ? '#3A4A43' : '#CBD5E1', true: colors.primaryFill }}
      thumbColor="#FFFFFF"
      {...props}
    />
  );
}
