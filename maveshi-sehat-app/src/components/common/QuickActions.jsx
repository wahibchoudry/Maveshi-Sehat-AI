import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from './Text';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/QuickActionsStyles';

/** Card of shortcuts on the home pages: `actions` is a list of { screen, label, icon, Icon }. */
export default function QuickActions({ actions, params }) {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useStyles(getStyles);
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('Quick Actions')}</Text>
      <View style={styles.grid}>
        {actions.map(({ screen, label, icon, Icon = Feather }) => (
          <TouchableOpacity key={screen} style={styles.action} onPress={() => navigation.navigate(screen, params)}>
            <View style={styles.icon}>
              <Icon name={icon} size={24} color={colors.primary} />
            </View>
            <Text style={styles.label}>{t(label)}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}
