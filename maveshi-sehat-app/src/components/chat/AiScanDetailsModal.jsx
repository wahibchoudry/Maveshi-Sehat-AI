import React from 'react';
import { Image } from 'react-native';
import BottomSheet from '../common/BottomSheet';
import { InfoLine } from '../consultation/CaseInfo';
import { t, useTranslation } from '../../utils/translate';
import { scanTexts } from '../../utils/scanResult';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/AiScanDetailsModalStyles';

/** The AI scan that the farmer attached to a case. */
export default function AiScanDetailsModal({ visible, attachedAiRecord, onClose }) {
  const styles = useStyles(getStyles);
  const { isUrdu } = useTranslation();
  const record = attachedAiRecord || {};
  const uri = resolveAppImageUrl(record.imageUrl || record.uri);
  const tag = record.animalId || record.id;
  const { name, description, firstAid, breedKind, signs, spread } = scanTexts(record, isUrdu);
  const asList = (items) => items.map((item) => `• ${item}`).join('\n');
  return (
    <BottomSheet visible={visible} title={t('AI Scan Medical Report')} onClose={onClose}>
      {!!uri && <Image source={{ uri }} style={styles.image} resizeMode="cover" />}
      <InfoLine label={t('Diagnosis')} value={name} />
      <InfoLine label={t('Confidence Score')} value={record.confidence ? String(record.confidence) : ''} />
      <InfoLine label={t('Livestock Tag / ID')} value={tag ? `#${tag}` : ''} />
      <InfoLine label={t('Species & Breed')} value={[record.animalType, record.breed].filter(Boolean).join(' · ')} />
      <InfoLine label={t('Breed origin')} value={breedKind} />
      <InfoLine label={t('What the AI saw')} value={asList(signs)} />
      <InfoLine label={t('Clinical Observations:')} value={description} />
      <InfoLine label={t('Recommended First Aid:')} value={asList(firstAid)} />
      <InfoLine label={t('Can it spread?')} value={spread} />
    </BottomSheet>
  );
}
