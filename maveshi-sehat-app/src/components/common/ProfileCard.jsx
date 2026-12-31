import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Text } from './Text';
import StatsRow from './StatsRow';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/ProfileCardStyles';

/** Name, role, edit button and key numbers at the top of both profile pages. `verified` is shown below the role. */
export default function ProfileCard({ initials, name, role, verified, stats, onEdit }) {
  const { colors } = useTheme();
  const styles = useStyles(getStyles);
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{initials}</Text>
        </View>
        <View style={styles.details}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.role}>{role}</Text>
          {!!verified && (
            <View style={styles.verified}>
              <MaterialCommunityIcons name="check-decagram" size={14} color={colors.primary} />
              <Text style={styles.verifiedText}>{verified}</Text>
            </View>
          )}
        </View>
        <TouchableOpacity style={styles.edit} onPress={onEdit} accessibilityLabel={t('Edit Profile')}>
          <Feather name="edit-2" size={18} color={colors.primary} />
        </TouchableOpacity>
      </View>
      <View style={styles.stats}>
        <StatsRow items={stats} />
      </View>
    </View>
  );
}
