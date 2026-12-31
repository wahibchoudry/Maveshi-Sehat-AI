import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import BottomSheet from '../common/BottomSheet';
import { FieldLabel, TextField } from '../common/FormParts';
import { ActionButton } from '../consultation/CaseParts';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/PrescriptionModalStyles';

export default function PrescriptionModal({
  visible, diagnosis, setDiagnosis, prescriptionMedicines, onAddMedicineRow, onRemoveMedicineRow, onChangeMedicine,
  instructions, setInstructions, onSendPrescription, onClose
}) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <BottomSheet
      visible={visible}
      title={t('Write Prescription')}
      onClose={onClose}
      footer={<ActionButton label={t('Send Prescription')} onPress={onSendPrescription} />}
    >
      <FieldLabel>{t('Diagnosis')}</FieldLabel>
      <TextField value={diagnosis} onChangeText={setDiagnosis} placeholder={t('e.g. Foot and Mouth Disease (FMD)')} />

      <FieldLabel>{t('Medicines')}</FieldLabel>
      {prescriptionMedicines.map((medicine, index) => (
        <View key={index} style={styles.medicine}>
          <TextField value={medicine.name} onChangeText={(text) => onChangeMedicine(text, index, 'name')} placeholder={t('Medicine Name')} />
          <View style={styles.row}>
            <View style={styles.field}>
              <TextField value={medicine.dosage} onChangeText={(text) => onChangeMedicine(text, index, 'dosage')} placeholder={t('Dosage')} />
            </View>
            <View style={styles.field}>
              <TextField value={medicine.duration} onChangeText={(text) => onChangeMedicine(text, index, 'duration')} placeholder={t('Days')} />
            </View>
            {prescriptionMedicines.length > 1 && (
              <TouchableOpacity style={styles.remove} onPress={() => onRemoveMedicineRow(index)} accessibilityLabel={t('Remove')}>
                <Feather name="trash-2" size={18} color={colors.accentRed} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      ))}
      <ActionButton kind="secondary" icon="plus" label={t('Add medicine')} onPress={onAddMedicineRow} />

      <FieldLabel>{t('Special Instructions')}</FieldLabel>
      <TextField
        multiline
        value={instructions}
        onChangeText={setInstructions}
        placeholder={t('Write your advice for the farmer')}
      />
    </BottomSheet>
  );
}
