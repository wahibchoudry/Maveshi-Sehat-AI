import React, { useMemo } from 'react';
import { StatusBar, TouchableOpacity, View } from 'react-native';
import { Text } from './Text';
import DirectionIcon from './DirectionIcon';
import { useNavigation } from '@react-navigation/native';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/ScreenHeaderStyles';

/**
 * Plain green header: back button, title and optional buttons on the right. Children go below the title.
 * Set `back={false}` on the pages of the bottom menu.
 */
export default function ScreenHeader({ title, right, back = true, onBack, children }) {
  const navigation = useNavigation();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  return (
    <View style={styles.header}>
      <StatusBar barStyle="light-content" backgroundColor={colors.headerBackground} />
      <View style={styles.row}>
        {back && (
          <TouchableOpacity style={styles.button} onPress={onBack || (() => navigation.goBack())} accessibilityLabel={t('Back')}>
            <DirectionIcon name="arrow-left" size={24} color={colors.headerText} />
          </TouchableOpacity>
        )}
        <Text heading style={[styles.title, !back && styles.titleAlone]} numberOfLines={1}>{title}</Text>
        {right || <View style={styles.button} />}
      </View>
      {children}
    </View>
  );
}
