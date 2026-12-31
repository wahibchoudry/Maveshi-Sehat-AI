import React from 'react';
import { Image, View } from 'react-native';
import { Text } from '../common/Text';
import Feather from 'react-native-vector-icons/Feather';
import { t } from '../../utils/translate';
import { formatDay } from '../../utils/days';
import { animalLabel } from '../../utils/vaccinations';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import { parseRecord } from '../../utils/consultations';

const timeOf = (item) => new Date(item.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Prescription or vaccination, as a card with labelled lines. Lines without a value are left out. */
function MedicalCard({ item, isMe, icon, title, lines, medicines, colors, styles }) {
  return (
    <View style={[styles.medicalWrapper, isMe ? styles.alignRight : styles.alignLeft]}>
      <View style={styles.medicalCard}>
        <View style={styles.medicalHeader}>
          <Feather name={icon} size={18} color={colors.primary} />
          <Text style={styles.medicalTitle}>{title}</Text>
        </View>
        {lines.filter(([, value]) => value).map(([label, value]) => (
          <View key={label} style={styles.medicalLine}>
            <Text style={styles.medicalLabel}>{label}</Text>
            <Text style={styles.medicalValue}>{value}</Text>
          </View>
        ))}
        {medicines?.length > 0 && (
          <View style={styles.medicalLine}>
            <Text style={styles.medicalLabel}>{t('Medicines')}</Text>
            {medicines.map((medicine, index) => (
              <View key={`${medicine.name}-${index}`} style={styles.medicine}>
                <Text style={styles.medicalValue}>{medicine.name}</Text>
                <Text style={styles.medicalLabel}>{[medicine.dosage, medicine.duration].filter(Boolean).join(' · ')}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
      <Text style={styles.messageTime}>{timeOf(item)}</Text>
    </View>
  );
}

export default function ChatMessageItem({ item, isMe, imageFailed, onImageError, colors, styles }) {
  if (item.is_prescription) {
    const data = parseRecord(item.prescription_data);
    if (!data) return null;
    return (
      <MedicalCard
        item={item}
        isMe={isMe}
        icon="file-text"
        title={t('Prescription')}
        lines={[[t('Diagnosis'), data.diagnosis], [t('Special Instructions'), data.instructions]]}
        medicines={Array.isArray(data.medicines) ? data.medicines : []}
        colors={colors}
        styles={styles}
      />
    );
  }

  if (item.is_vaccination) {
    const data = parseRecord(item.vaccination_data);
    if (!data) return null;
    return (
      <MedicalCard
        item={item}
        isMe={isMe}
        icon="calendar"
        title={t('Vaccination')}
        lines={[
          [t('Animal'), animalLabel(data.animalType, data.animalTag)],
          [t('Vaccine'), t(data.vaccineName)],
          [t('Date given'), formatDay(data.vaccineDate)],
          [data.vaccineDate ? t('Next dose') : t('Due date'), formatDay(data.nextDueDate)],
          [t('Next dose after that'), formatDay(data.repeatDate)],
          [t('Notes'), data.notes]
        ]}
        colors={colors}
        styles={styles}
      />
    );
  }

  const text = typeof item.message === 'string' ? item.message.trim() : '';
  const uri = resolveAppImageUrl(item.image_url);
  if (!text && !uri) return null;
  const textStyle = [styles.messageText, isMe ? styles.messageTextMe : styles.messageTextPartner];

  return (
    <View style={[styles.bubble, isMe ? [styles.alignRight, styles.bubbleMe] : [styles.alignLeft, styles.bubblePartner]]}>
      {!!uri && !imageFailed && (
        <Image source={{ uri }} style={styles.bubbleImage} resizeMode="cover" onError={() => onImageError(item.id)} />
      )}
      {!!uri && imageFailed && <Text style={textStyle}>{t('Attachment unavailable')}</Text>}
      {!!text && <Text style={textStyle}>{text}</Text>}
      <Text style={[styles.messageTime, isMe && styles.messageTimeMe]}>{timeOf(item)}</Text>
    </View>
  );
}
