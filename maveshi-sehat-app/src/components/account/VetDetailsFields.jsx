import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text, TextInput } from '../common/Text';
import BottomSheet from '../common/BottomSheet';
import { ActionButton } from '../consultation/CaseParts';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VetDetailsFieldsStyles';

const DOCUMENTS = {
  license: { title: 'PVMC License Document', prompt: 'Upload PVMC License Document' },
  cnic: { title: 'Doctor National CNIC Document', prompt: 'Upload Doctor CNIC (Front/Back)' }
};

/** The fields of a vet's details and documents. `form` comes from useVetDetails. */
export default function VetDetailsFields({ form }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const { details, change, uploading, addPhoto } = form;
  const [choosing, setChoosing] = useState(null); // The document a photo is being chosen for

  const choose = (source) => {
    setChoosing(null);
    void addPhoto(choosing, source);
  };

  const renderField = (name, label, icon, props) => (
    <>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputContainer}>
        <Feather name={icon} size={20} color={colors.primary} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholderTextColor={colors.inputPlaceholder}
          value={details[name]}
          onChangeText={(value) => change({ [name]: value })}
          {...props}
        />
      </View>
    </>
  );

  const renderDocument = (name) => {
    const isBusy = uploading === name;
    const isDone = !isBusy && !!details[`${name}DocumentUrl`];
    return (
      <>
        <Text style={styles.label}>{t(DOCUMENTS[name].title)}</Text>
        <TouchableOpacity
          style={[styles.inputContainer, styles.document, isDone && styles.documentDone]}
          activeOpacity={0.8}
          onPress={() => setChoosing(name)}
          disabled={!!uploading}
        >
          <Feather name={isBusy ? 'loader' : isDone ? 'check-circle' : 'upload-cloud'} size={20} color={colors.primary} />
          <Text style={styles.documentText}>
            {isBusy ? t('Uploading...') : isDone ? t('Photo added. Tap to change it.') : t(DOCUMENTS[name].prompt)}
          </Text>
        </TouchableOpacity>
      </>
    );
  };

  return (
    <>
      {renderField('pvmcNumber', t('PVMC License Number'), 'file-text', { placeholder: 'PVMC-1234', autoCapitalize: 'characters' })}
      {renderField('cnic', t('Doctor National CNIC'), 'credit-card', { placeholder: '35201-1234567-1', keyboardType: 'numeric', maxLength: 15 })}
      {renderField('specialization', t('Specialization'), 'award', { placeholder: t('e.g. Livestock Generalist, Dairy Cattle') })}
      {renderField('experienceYears', t('Experience (Years)'), 'clock', { placeholder: '5', keyboardType: 'numeric', maxLength: 2 })}

      <View style={styles.notice}>
        <Text style={styles.noticeTitle}>{t('Official Verification Notice')}</Text>
        <Text style={styles.noticeText}>
          {t('The administrator will inspect your official PVMC License against your CNIC to ensure details match before granting full platform consultation access.')}
        </Text>
      </View>

      {renderDocument('license')}
      {renderDocument('cnic')}

      <BottomSheet visible={!!choosing} title={choosing ? t(DOCUMENTS[choosing].prompt) : ''} onClose={() => setChoosing(null)}>
        <View style={styles.sources}>
          <ActionButton icon="camera" label={t('Take Photo')} onPress={() => choose('camera')} />
          <ActionButton kind="secondary" icon="image" label={t('Upload from Gallery')} onPress={() => choose('gallery')} />
        </View>
      </BottomSheet>
    </>
  );
}
