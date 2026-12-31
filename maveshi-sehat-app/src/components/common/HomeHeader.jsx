import React from 'react';
import { StatusBar, TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from './Text';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/HomeHeaderStyles';

/** Greeting and notification bell at the top of both home pages. */
export default function HomeHeader({ name, unread, onOpenNotifications }) {
  const { colors, isDark } = useTheme();
  const styles = useStyles(getStyles);
  return (
    <View style={styles.header}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      <View style={styles.text}>
        <Text style={styles.greeting}>{t('Assalam-o-Alaikum')}</Text>
        <Text style={styles.name}>{name}</Text>
      </View>
      <TouchableOpacity style={styles.bell} onPress={onOpenNotifications} accessibilityLabel={t('Notifications')}>
        <Feather name="bell" size={22} color={colors.textPrimary} />
        {unread > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread}</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}
