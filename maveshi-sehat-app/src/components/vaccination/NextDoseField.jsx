import React from 'react';
import { View } from 'react-native';
import { ChoiceButtons, FieldLabel } from '../common/FormParts';
import DateField from '../common/DateField';
import { addDays, addMonths } from '../../utils/days';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VaccinationFormStyles';

const OPTIONS = [
  { value: 'none', label: 'Not needed' },
  { value: '6', label: 'In 6 months' },
  { value: '12', label: 'In 1 year' },
  { value: 'date', label: 'Another date' }
];

/** The day the next dose is due under a choice, or an empty text. */
export const nextDoseDay = ({ choice, day }, given) => {
  if (choice === 'none') return '';
  return choice === 'date' ? day : addMonths(given, Number(choice));
};

export const NO_NEXT_DOSE = { choice: 'none', day: '' };

/** Asks when the dose after the one on the day `given` is due. */
export default function NextDoseField({ label = t('Next dose'), value, onChange, given }) {
  const styles = useStyles(getStyles);
  return (
    <>
      <FieldLabel>{label}</FieldLabel>
      <ChoiceButtons
        options={OPTIONS.map((option) => ({ ...option, label: t(option.label) }))}
        value={value.choice}
        onChange={(choice) => onChange({ ...value, choice })}
      />
      {value.choice === 'date' && (
        <View style={styles.nextDate}>
          <DateField value={value.day} onChange={(day) => onChange({ ...value, day })} min={addDays(given, 1)} />
        </View>
      )}
    </>
  );
}
