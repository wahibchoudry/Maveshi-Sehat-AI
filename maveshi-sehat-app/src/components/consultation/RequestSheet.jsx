import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import BottomSheet from '../common/BottomSheet';
import { ChoiceButtons, FieldLabel, TextField } from '../common/FormParts';
import { ActionButton } from './CaseParts';
import { ScanRow } from './CaseInfo';
import { consultationRequest, doctorName, showError } from '../../utils/consultations';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/RequestSheetStyles';

const VISIT_HOURS = [8, 10, 12, 14, 16, 18];
const pad = (number) => String(number).padStart(2, '0');

/** The next seven days. Today is left out once its last visit time has passed. */
const visitDays = () => {
  const days = [];
  for (let ahead = 0; days.length < 7; ahead += 1) {
    const date = new Date();
    date.setDate(date.getDate() + ahead);
    if (ahead > 0 || date.getHours() < VISIT_HOURS.at(-1)) {
      let label = date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
      if (ahead === 0) label = t('Today');
      if (ahead === 1) label = t('Tomorrow');
      days.push({ value: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, label, isToday: ahead === 0 });
    }
  }
  return days;
};

const visitTimes = (isToday) => VISIT_HOURS
  .filter((hour) => !isToday || hour > new Date().getHours())
  .map((hour) => ({
    value: `${pad(hour)}:00`,
    label: new Date(2000, 0, 1, hour).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }));

const typesFor = (vet) => [
  vet?.consultation_mode !== 'Video Only' && { value: 'chat', label: t('Chat') },
  vet?.consultation_mode !== 'Chat Only' && { value: 'video', label: t('Video call') },
  { value: 'physical', label: t('Farm visit') }
].filter(Boolean);

const scanReason = (record) => {
  if (!record) return '';
  const tag = record.animalId || record.id;
  return `AI Scan: ${record.disease || record.name || 'Livestock Condition'}${tag ? ` (Livestock #${tag})` : ''}`;
};

/** Form for asking a doctor for a consultation. */
export default function RequestSheet({ vet, record, onClose, onSent }) {
  const styles = useStyles(getStyles);
  const [type, setType] = useState('chat');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [sending, setSending] = useState(false);
  const days = visitDays();
  const times = visitTimes(days.find(({ value }) => value === day)?.isToday);

  useEffect(() => {
    if (!vet) return;
    setType(typesFor(vet)[0].value);
    setReason(scanReason(record));
    setReasonError('');
    setDay('');
    setTime('');
  }, [vet, record]);

  const submit = async () => {
    if (reason.trim().length < 5) {
      setReasonError(t('Please describe the problem in a few words.'));
      return;
    }
    if (type === 'physical' && (!day || !times.some(({ value }) => value === time))) {
      Alert.alert(t('Required'), t('Please choose a day and time for the visit.'));
      return;
    }
    setSending(true);
    try {
      await consultationRequest('/api/consultations', 'POST', {
        vet_id: vet.id,
        type,
        reason: reason.trim(),
        appointment_date: type === 'physical' ? `${day} ${time}` : null,
        ai_record_data: record || null
      });
      onSent();
    } catch (err) {
      showError(err);
    } finally {
      setSending(false);
    }
  };

  return (
    <BottomSheet
      visible={!!vet}
      title={t('Request consultation')}
      subtitle={doctorName(vet?.full_name)}
      onClose={onClose}
      footer={<ActionButton label={t('Send request')} busy={sending} onPress={submit} />}
    >
      <FieldLabel>{t('How would you like to consult?')}</FieldLabel>
      <ChoiceButtons options={typesFor(vet)} value={type} onChange={setType} />
      {type === 'physical' && (
        <>
          <FieldLabel>{t('Day')}</FieldLabel>
          <ChoiceButtons options={days} value={day} onChange={setDay} />
          <FieldLabel>{t('Time')}</FieldLabel>
          <ChoiceButtons options={times} value={time} onChange={setTime} />
        </>
      )}
      <FieldLabel>{t('What is the problem?')}</FieldLabel>
      <TextField
        multiline
        value={reason}
        error={reasonError}
        onChangeText={(text) => {
          setReason(text);
          setReasonError('');
        }}
        placeholder={t('e.g. My cow has not eaten since yesterday')}
      />
      {record && <ScanRow record={record} style={styles.scan} />}
    </BottomSheet>
  );
}
