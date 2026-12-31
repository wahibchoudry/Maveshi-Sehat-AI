import React from 'react';
import { Image, TouchableOpacity, View } from 'react-native';
import { Text } from '../common/Text';
import DirectionIcon from '../common/DirectionIcon';
import Feather from 'react-native-vector-icons/Feather';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import { formatDate, OUTCOME_LABELS } from '../../utils/consultations';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/CaseInfoStyles';

export function Section({ title, children, style }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.section, styles.sectionBox, style]}>
      {!!title && <Text style={[styles.sectionTitle, styles.sectionText]}>{title}</Text>}
      {children}
    </View>
  );
}

export function InfoLine({ label, value }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  if (!value) return null;
  return (
    <View style={styles.line}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, styles.sectionText]}>{value}</Text>
    </View>
  );
}

/** The AI scan attached to a case, as one tappable row. */
export function ScanRow({ record, onPress, style }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const uri = resolveAppImageUrl(record.imageUrl || record.uri);
  const animal = record.animalId ? `${t('Animal')} #${record.animalId}` : '';
  return (
    <TouchableOpacity
      style={[styles.scan, styles.sectionBox, style]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
    >
      {uri ? <Image source={{ uri }} style={styles.scanImage} /> : (
        <Feather name="file-text" size={20} color={colors.textSecondary} />
      )}
      <View style={styles.scanText}>
        <Text style={[styles.scanTitle, styles.sectionText]} numberOfLines={1}>
          {record.disease || record.name || t('AI scan')}
        </Text>
        <Text style={styles.aiScanReportText} numberOfLines={1}>
          {[t('AI scan report'), animal].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {onPress && <DirectionIcon name="chevron-right" size={18} color={colors.textMuted} />}
    </TouchableOpacity>
  );
}

/** How the doctor closed the case. */
export function CaseResult({ consultation, style }) {
  if (consultation?.status !== 'completed') return null;
  return (
    <Section title={t("Doctor's advice")} style={style}>
      <InfoLine label={t('Result')} value={t(OUTCOME_LABELS[consultation.outcome] || 'Closed')} />
      <InfoLine label={t('Advice')} value={consultation.discharge_notes} />
      <InfoLine label={t('Follow-up')} value={formatDate(consultation.follow_up_date)} />
    </Section>
  );
}
