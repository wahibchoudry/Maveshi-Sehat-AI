import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import BottomSheet from '../common/BottomSheet';
import DateField from '../common/DateField';
import { FieldLabel } from '../common/FormParts';
import { ActionButton } from '../consultation/CaseParts';
import { InfoLine } from '../consultation/CaseInfo';
import NextDoseField, { NO_NEXT_DOSE, nextDoseDay } from './NextDoseField';
import { consultationRequest, showError } from '../../utils/consultations';
import { addDays, formatDay, today } from '../../utils/days';
import { animalLabel } from '../../utils/vaccinations';
import { t } from '../../utils/translate';

/**
 * Asks when a planned vaccination was given. The next dose is up to the vet who advised it; the farmer chooses it only
 * for their own entries.
 */
export default function DoneSheet({ item, onSaved, onClose }) {
  const [givenDay, setGivenDay] = useState(today());
  const [next, setNext] = useState(NO_NEXT_DOSE);
  const [saving, setSaving] = useState(false);
  const byVet = item?.source === 'vet';

  useEffect(() => {
    if (!item) return;
    setGivenDay(today());
    setNext(NO_NEXT_DOSE);
  }, [item]);

  const save = async () => {
    const nextDueDate = byVet ? '' : nextDoseDay(next, givenDay);
    if (!byVet && next.choice === 'date' && !nextDueDate) {
      Alert.alert(t('Required'), t('Please choose the date of the next dose.'));
      return;
    }
    setSaving(true);
    try {
      await consultationRequest(`/api/farmer/vaccinations/${item.id}/complete`, 'PUT', { givenDate: givenDay, nextDueDate });
      onSaved();
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible={!!item}
      title={t('Mark as given')}
      subtitle={item ? `${t(item.vaccine_name)} · ${animalLabel(item.animal_type, item.animal_tag)}` : ''}
      onClose={onClose}
      footer={<ActionButton label={t('Save vaccination')} busy={saving} onPress={save} />}
    >
      <FieldLabel>{t('Date given')}</FieldLabel>
      <DateField value={givenDay} onChange={setGivenDay} max={today()} />
      {!byVet && <NextDoseField value={next} onChange={setNext} given={givenDay} />}
      {byVet && !!item.repeat_days && (
        <>
          <InfoLine label={t('Next dose')} value={formatDay(addDays(givenDay, item.repeat_days))} />
          <InfoLine label={t('Advised by')} value={item.vet_name} />
        </>
      )}
    </BottomSheet>
  );
}
