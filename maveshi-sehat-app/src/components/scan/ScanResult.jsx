import React, { useState } from 'react';
import { Image, TouchableOpacity, View } from 'react-native';
import { Text } from '../common/Text';
import Feather from 'react-native-vector-icons/Feather';
import { InfoLine, Section } from '../consultation/CaseInfo';
import Pill from '../common/Pill';
import { useTheme } from '../../utils/themeContext';
import { t, useTranslation } from '../../utils/translate';
import { scanRisk, scanTexts, vetUrgency } from '../../utils/scanResult';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/ScanResultStyles';

/** A list with an icon before every line. */
function IconList({ items, icon, color }) {
  const styles = useStyles(getStyles);
  return items.map((item) => (
    <View key={item} style={styles.step}>
      <Feather name={icon} size={16} color={color} style={styles.listIcon} />
      <Text style={[styles.stepText, styles.mainText]}>{item}</Text>
    </View>
  ));
}

/** What the AI found: the disease, the signs it saw, first aid and what to avoid. The rest is behind "More details". */
export default function ScanResult({ result, photoUri }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const { isUrdu } = useTranslation();
  const [open, setOpen] = useState(false);
  const photo = <Image source={{ uri: photoUri }} style={styles.photo} />;

  if (result.isCattle === false) {
    return (
      <>
        {photo}
        <Section>
          <Text style={[styles.title, styles.first, styles.mainText]}>{t('We could not check this photo')}</Text>
          <Text style={[styles.text, styles.mutedText]}>
            {t('No animal was clearly visible. Take a clear photo of the affected part of a cow, buffalo or goat, in good light.')}
          </Text>
        </Section>
      </>
    );
  }

  const { label, tone } = result.detected ? scanRisk(result) : { label: 'Healthy', tone: 'green' };
  const urgency = vetUrgency(result);
  const { name, description, firstAid: steps, breed, breedKind, signs, avoid, spread } = scanTexts(result, isUrdu);

  return (
    <>
      {photo}
      <Section>
        <View style={styles.pills}>
          <Pill label={t(label)} tone={tone} />
          {urgency && <Pill label={t(urgency.label)} tone={urgency.tone} />}
        </View>
        <Text style={[styles.title, styles.mainText]}>{name}</Text>
        <Text style={[styles.animal, styles.mutedText]}>
          {[result.animalId, t(result.animalType)].filter(Boolean).join(' · ')}
        </Text>
        {!!breed && (
          <>
            <Text style={[styles.animal, styles.mutedText]}>{t('Likely breed')}: {breed}</Text>
            <Text style={[styles.animal, styles.mutedText]}>{breedKind}</Text>
          </>
        )}
        <Text style={[styles.note, (result.needsVetReview ? styles.warningText : styles.mutedText)]}>
          {result.needsVetReview
            ? t('The AI is not confident about this result. Please have a vet confirm it.')
            : t('This is an AI check. Only a vet can confirm it.')}
        </Text>
      </Section>

      {signs.length > 0 && (
        <Section title={t('What the AI saw')}>
          <IconList items={signs} icon="eye" color={colors.textSecondary} />
        </Section>
      )}

      {steps.length > 0 && (
        <Section title={result.detected ? t('First aid before the vet comes') : t('Keep your animal healthy')}>
          {steps.map((step, index) => (
            <View key={step} style={styles.step}>
              <Text style={styles.number}>{index + 1}</Text>
              <Text style={[styles.stepText, styles.mainText]}>{step}</Text>
            </View>
          ))}
        </Section>
      )}

      {avoid.length > 0 && (
        <Section title={t('What not to do')}>
          <IconList items={avoid} icon="x" color={colors.accentRed} />
        </Section>
      )}

      <Section style={styles.details}>
        <TouchableOpacity
          style={styles.toggle}
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
        >
          <Text style={[styles.toggleText, styles.mainText]}>{t('More details')}</Text>
          <Feather name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        {open && (
          <View style={styles.lines}>
            <InfoLine label={t('Description')} value={description} />
            <InfoLine label={t('Can it spread?')} value={spread} />
            <InfoLine label={t('Confidence')} value={result.confidence} />
            <InfoLine label={t('Scan time')} value={result.date} />
          </View>
        )}
      </Section>
    </>
  );
}
