import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from './Text';
import DirectionIcon from './DirectionIcon';
import { t } from '../../utils/translate';
import { addMonths, formatDay, fromDay, toDay, today } from '../../utils/days';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/DateFieldStyles';

const WEEKDAYS = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, 1 + index)); // 1 January 2024 was a Monday

/** The weeks of a month, from Monday, with null for the places before and after it. */
const weeksOf = (month) => {
  const first = fromDay(month);
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Array((first.getDay() + 6) % 7).fill(null);
  for (let day = 1; day <= length; day += 1) cells.push(toDay(new Date(first.getFullYear(), first.getMonth(), day)));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
};

const monthOf = (day) => `${day.slice(0, 7)}-01`;

function DayCell({ day, selected, disabled, onPress }) {
  const styles = useStyles(getStyles);
  if (!day) return <View style={styles.cell} />;
  let textStyle = styles.dayText;
  if (disabled) textStyle = styles.dayTextOff;
  if (selected) textStyle = styles.dayTextOn;
  return (
    <TouchableOpacity
      style={[styles.cell, styles.day, day === today() && styles.dayToday, selected && styles.dayOn]}
      onPress={() => onPress(day)}
      disabled={disabled}
      accessibilityLabel={formatDay(day)}
      accessibilityState={{ selected, disabled }}
    >
      <Text style={textStyle}>{Number(day.slice(8))}</Text>
    </TouchableOpacity>
  );
}

/** A date as YYYY-MM-DD, chosen on a calendar that opens below the field. `min` and `max` limit the days. */
export default function DateField({ value, onChange, min, max }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthOf(value || min || today()));

  const toggle = () => {
    setMonth(monthOf(value || min || today()));
    setOpen(!open);
  };
  const choose = (day) => {
    onChange(day);
    setOpen(false);
  };
  const previousOff = !!min && month <= monthOf(min);
  const nextOff = !!max && month >= monthOf(max);

  return (
    <View>
      <TouchableOpacity style={[styles.field, open && styles.fieldOpen]} onPress={toggle} accessibilityRole="button">
        <Feather name="calendar" size={18} color={colors.primary} />
        <Text style={[styles.value, !value && styles.placeholder]}>{value ? formatDay(value) : t('Choose a date')}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
      </TouchableOpacity>
      {open && (
        <View style={styles.panel}>
          <View style={styles.head}>
            <TouchableOpacity
              style={[styles.arrow, previousOff && styles.arrowOff]}
              onPress={() => setMonth(addMonths(month, -1))}
              disabled={previousOff}
              accessibilityLabel={t('Previous month')}
            >
              <DirectionIcon name="chevron-left" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.month}>{fromDay(month).toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text>
            <TouchableOpacity
              style={[styles.arrow, nextOff && styles.arrowOff]}
              onPress={() => setMonth(addMonths(month, 1))}
              disabled={nextOff}
              accessibilityLabel={t('Next month')}
            >
              <DirectionIcon name="chevron-right" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <View style={styles.week}>
            {WEEKDAYS.map((date) => (
              <Text key={date.getDate()} style={styles.weekday}>{date.toLocaleDateString([], { weekday: 'short' })}</Text>
            ))}
          </View>
          {weeksOf(month).map((week, index) => (
            <View key={`${month}-${index}`} style={styles.week}>
              {week.map((day, place) => (
                <DayCell
                  key={day || `empty-${place}`}
                  day={day}
                  selected={!!day && day === value}
                  disabled={!!day && ((!!min && day < min) || (!!max && day > max))}
                  onPress={choose}
                />
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
