import React from 'react';
import BottomSheet from '../common/BottomSheet';
import { ChoiceButtons, FieldLabel, TextField } from '../common/FormParts';
import { ActionButton } from '../consultation/CaseParts';
import { OUTCOME_LABELS } from '../../utils/consultations';
import { t } from '../../utils/translate';

/** The doctor's form for closing a case. */
export default function ClinicalResolutionModal({
  visible, selectedOutcome, setSelectedOutcome, dischargeNotes, setDischargeNotes,
  followUpDays, setFollowUpDays, submitting, onConfirmResolution, onClose
}) {
  return (
    <BottomSheet
      visible={visible}
      title={t('Close case')}
      subtitle={t('The farmer will see the result and your advice.')}
      onClose={onClose}
      footer={<ActionButton label={t('Close case')} busy={submitting} onPress={onConfirmResolution} />}
    >
      <FieldLabel>{t('Result')}</FieldLabel>
      <ChoiceButtons
        stacked
        options={Object.entries(OUTCOME_LABELS).map(([value, label]) => ({ value, label: t(label) }))}
        value={selectedOutcome}
        onChange={setSelectedOutcome}
      />
      <FieldLabel>{t('Advice for the farmer')}</FieldLabel>
      <TextField
        multiline
        value={dischargeNotes}
        onChangeText={setDischargeNotes}
        placeholder={t('e.g. Ensure dry bedding, monitor temperature for 48 hours, report any relapse...')}
      />
      <FieldLabel>{t('Remind the farmer to follow up')}</FieldLabel>
      <ChoiceButtons
        options={[
          { value: 'none', label: t('None') },
          { value: '3', label: t('3 Days') },
          { value: '7', label: t('7 Days') },
          { value: '14', label: t('14 Days') }
        ]}
        value={followUpDays}
        onChange={setFollowUpDays}
      />
    </BottomSheet>
  );
}
