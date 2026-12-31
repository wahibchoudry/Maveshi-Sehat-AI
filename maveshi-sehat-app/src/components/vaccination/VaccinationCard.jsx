import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from '../common/Text';
import Pill from '../common/Pill';
import { formatDay } from '../../utils/days';
import { animalLabel, describeDue, isDone } from '../../utils/vaccinations';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VaccinationCardStyles';

/** One vaccination. `role` is who looks at it, `children` are the buttons below, `plain` leaves out the card around it. */
export default function VaccinationCard({ item, role = 'farmer', onRemove, plain, children }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const { label, tone } = describeDue(item);
  const addedBy = role === 'farmer' ? t('Added by you') : t('Added by the farmer');
  const date = isDone(item)
    ? `${t('Date given')}: ${formatDay(item.vaccine_date)}`
    : `${t('Due date')}: ${formatDay(item.next_due_date)}`;
  return (
    <View style={plain ? styles.plain : styles.card}>
      <View style={styles.head}>
        <View style={styles.titles}>
          <Text style={styles.name}>{t(item.vaccine_name)}</Text>
          <Text style={styles.animal}>{animalLabel(item.animal_type, item.animal_tag)}</Text>
        </View>
        <Pill label={label} tone={tone} />
      </View>
      <View style={styles.line}>
        <Feather name="calendar" size={14} color={colors.textSecondary} />
        <Text style={styles.lineText}>{date}</Text>
      </View>
      <View style={styles.line}>
        <Feather name="user" size={14} color={colors.textSecondary} />
        <Text style={styles.lineText}>{item.source === 'vet' ? `${t('Advised by')} ${item.vet_name}` : addedBy}</Text>
      </View>
      {!!item.notes && <Text style={styles.notes}>{item.notes}</Text>}
      {!!children && (
        <View style={styles.actions}>
          {children}
          <TouchableOpacity style={styles.remove} onPress={onRemove} accessibilityLabel={t('Remove')}>
            <Feather name="trash-2" size={18} color={colors.accentRed} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
