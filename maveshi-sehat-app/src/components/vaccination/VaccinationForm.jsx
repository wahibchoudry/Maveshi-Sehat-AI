import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import BottomSheet from '../common/BottomSheet';
import DateField from '../common/DateField';
import { ChoiceButtons, FieldLabel, TextField } from '../common/FormParts';
import SelectField from '../common/SelectField';
import { ActionButton } from '../consultation/CaseParts';
import NextDoseField, { NO_NEXT_DOSE, nextDoseDay } from './NextDoseField';
import { consultationRequest } from '../../utils/consultations';
import { today } from '../../utils/days';
import { animalLabel, SPECIES, VACCINES } from '../../utils/vaccinations';
import { t } from '../../utils/translate';

const OTHER = 'other';

const emptyForm = () => ({
  tag: '', species: 'Cow', newTag: '', vaccine: '', otherVaccine: '', given: false,
  due: '', givenDay: today(), next: NO_NEXT_DOSE, notes: ''
});

/** The form filled in from a vaccination that is repeated, or from the animal of a case. */
const startForm = ({ animal, vaccine }) => {
  const known = VACCINES.includes(vaccine);
  return {
    ...emptyForm(),
    ...(animal?.tag && { tag: animal.tag }),
    ...(SPECIES.includes(animal?.type) && { species: animal.type }),
    ...(vaccine && { vaccine: known ? vaccine : OTHER, otherVaccine: known ? '' : vaccine })
  };
};

/**
 * Plans a vaccination or records one that was given. The vet and the farmer use the same form; `onSubmit` gets the
 * vaccination and returns whether it was saved. `animalsPath` lists the farmer's animals, `start` holds first values.
 * With `planNextDose`, for the vet, a planned dose also gets the date of the one after it.
 */
export default function VaccinationForm({ visible, title, submitLabel, animalsPath, start, planNextDose, onSubmit, onClose }) {
  const [form, setForm] = useState(emptyForm);
  const [animals, setAnimals] = useState([]);
  const [saving, setSaving] = useState(false);
  const change = (values) => setForm((prev) => ({ ...prev, ...values }));

  useEffect(() => {
    if (!visible) return undefined;
    let closed = false;
    setForm(startForm(start || {}));
    // Without the list the animal can still be typed in
    consultationRequest(animalsPath)
      .then((list) => { if (!closed) setAnimals(list); })
      .catch(() => {});
    return () => { closed = true; };
  }, [visible, start, animalsPath]);

  const startAnimal = start?.animal?.tag ? [start.animal] : [];
  const known = [...startAnimal, ...animals.filter(({ tag }) => tag !== startAnimal[0]?.tag)];
  const animal = known.find(({ tag }) => tag === form.tag);
  // Without a list, or once an ID is typed, the animal is a new one
  const isNewAnimal = !animal && (form.tag === OTHER || !!form.newTag || known.length === 0);

  const submit = async () => {
    const vaccineName = form.vaccine === OTHER ? form.otherVaccine.trim() : form.vaccine;
    const nextDay = nextDoseDay(form.next, form.given ? form.givenDay : form.due || today());
    const asksNext = form.given || planNextDose;
    let problem = '';
    if (!animal && !isNewAnimal) problem = t('Please choose an animal.');
    else if (vaccineName.length < 2) problem = t('Please choose a vaccine.');
    else if (!form.given && !form.due) problem = t('Please choose the date it is due.');
    else if (asksNext && form.next.choice === 'date' && !nextDay) problem = t('Please choose the date of the next dose.');
    if (problem) {
      Alert.alert(t('Required'), problem);
      return;
    }
    setSaving(true);
    const saved = await onSubmit({
      vaccineName,
      animalType: animal?.type || form.species,
      animalTag: animal?.tag || form.newTag.trim(),
      vaccineDate: form.given ? form.givenDay : '',
      nextDueDate: form.given ? nextDay : form.due,
      ...(planNextDose && !form.given && { repeatDate: nextDay }),
      notes: form.notes.trim()
    });
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      title={title}
      onClose={onClose}
      footer={<ActionButton label={submitLabel} busy={saving} onPress={submit} />}
    >
      {known.length > 0 && (
        <>
          <FieldLabel>{t('Animal')}</FieldLabel>
          <SelectField
            options={known.map(({ tag, type }) => ({ value: tag, label: animalLabel(type, tag) }))}
            extra={{ value: OTHER, label: t('Another animal') }}
            value={isNewAnimal ? OTHER : form.tag}
            onChange={(tag) => change({ tag, newTag: '' })}
            placeholder={t('Choose an animal')}
            searchPlaceholder={t('Search by ID')}
          />
        </>
      )}
      {isNewAnimal && (
        <>
          <FieldLabel>{t('Cow or buffalo?')}</FieldLabel>
          <ChoiceButtons
            options={SPECIES.map((value) => ({ value, label: t(value) }))}
            value={form.species}
            onChange={(species) => change({ species })}
          />
          <FieldLabel>{t('Animal ID (optional)')}</FieldLabel>
          <TextField
            value={form.newTag}
            onChangeText={(newTag) => change({ newTag })}
            placeholder={t('e.g. COW-7')}
            autoCapitalize="characters"
            maxLength={40}
          />
        </>
      )}

      <FieldLabel>{t('Vaccine')}</FieldLabel>
      <SelectField
        options={VACCINES.map((value) => ({ value, label: t(value) }))}
        extra={{ value: OTHER, label: t('Another vaccine') }}
        value={form.vaccine}
        onChange={(vaccine) => change({ vaccine })}
        placeholder={t('Choose a vaccine')}
      />
      {form.vaccine === OTHER && (
        <>
          <FieldLabel>{t('Vaccine Name')}</FieldLabel>
          <TextField value={form.otherVaccine} onChangeText={(otherVaccine) => change({ otherVaccine })} maxLength={100} />
        </>
      )}

      <FieldLabel>{t('Has it been given?')}</FieldLabel>
      <ChoiceButtons
        options={[{ value: false, label: t('Not yet') }, { value: true, label: t('Already given') }]}
        value={form.given}
        onChange={(given) => change({ given })}
      />
      {form.given ? (
        <>
          <FieldLabel>{t('Date given')}</FieldLabel>
          <DateField key="given" value={form.givenDay} onChange={(givenDay) => change({ givenDay })} max={today()} />
          <NextDoseField value={form.next} onChange={(next) => change({ next })} given={form.givenDay} />
        </>
      ) : (
        <>
          <FieldLabel>{t('Due date')}</FieldLabel>
          <DateField key="due" value={form.due} onChange={(due) => change({ due })} min={today()} />
          {planNextDose && !!form.due && (
            <NextDoseField
              label={t('Next dose after that')}
              value={form.next}
              onChange={(next) => change({ next })}
              given={form.due}
            />
          )}
        </>
      )}

      <FieldLabel>{t('Notes (optional)')}</FieldLabel>
      <TextField multiline value={form.notes} onChangeText={(notes) => change({ notes })} maxLength={500} />
    </BottomSheet>
  );
}
