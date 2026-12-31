import React from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from '../common/Text';
import { formatVisitTime, partnerOf } from '../../utils/consultations';
import { fromDay } from '../../utils/days';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VisitRowStyles';

/** A farm visit the vet has accepted: day, farmer, time, place and a button to call. */
export default function VisitRow({ item, onPress }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const farmer = partnerOf(item, 'vet');
  const day = fromDay(item.appointment_at);
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.date}>
        <Text style={styles.day}>{day.getDate()}</Text>
        <Text style={styles.month}>{day.toLocaleDateString([], { month: 'short' })}</Text>
      </View>
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>{farmer.name}</Text>
        <Text style={styles.detail} numberOfLines={1}>{formatVisitTime(item.appointment_at)}</Text>
        {!!farmer.detail && <Text style={styles.detail} numberOfLines={1}>{farmer.detail}</Text>}
      </View>
      {!!farmer.phone && (
        <TouchableOpacity
          style={styles.call}
          onPress={() => { Linking.openURL(`tel:${farmer.phone}`).catch(() => {}); }}
          accessibilityLabel={t('Call')}
        >
          <Feather name="phone" size={20} color={colors.primary} />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}
