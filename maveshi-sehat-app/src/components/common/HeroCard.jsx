import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Text } from './Text';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/HeroCardStyles';

/** Green main card of both home pages, with one button. `children` are shown between the text and the button. */
export default function HeroCard({ title, subtitle, icon, buttonLabel, buttonIcon, onPress, children }) {
  const styles = useStyles(getStyles);
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      <View style={styles.top}>
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={styles.icon}>
          <MaterialCommunityIcons name={icon} size={32} color="#FFFFFF" />
        </View>
      </View>
      {children}
      <View style={styles.button}>
        <Feather name={buttonIcon} size={18} color="#047857" />
        <Text style={styles.buttonText}>{buttonLabel}</Text>
      </View>
    </TouchableOpacity>
  );
}
