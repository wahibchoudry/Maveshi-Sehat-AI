import React, { useCallback, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Text } from '../../components/common/Text';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import ScreenHeader from '../../components/common/ScreenHeader';
import AiScanDetailsModal from '../../components/chat/AiScanDetailsModal';
import { ActionButton, Avatar, CaseRow, ListState, StatusPill } from '../../components/consultation/CaseParts';
import { CaseResult, InfoLine, ScanRow, Section } from '../../components/consultation/CaseInfo';
import {
  acceptRequest, confirmCancel, confirmDecline, confirmFollowUp, confirmRemove, consultationRequest, describeType,
  formatDate, formatVisitTime, isActive, isOpen, isPending, openCase, parseRecord, partnerOf, showError
} from '../../utils/consultations';
import VaccinationCard from '../../components/vaccination/VaccinationCard';
import { getProfile } from '../../utils/profileStore';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/ConsultationDetailsScreenStyles';
import useBottomSpace from '../../hooks/useBottomSpace';

/** Everything about one case, and the earlier cases with the same person. */
export default function ConsultationDetailsScreen() {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const { consultationId } = useRoute().params || {};
  const { colors } = useTheme();
  const bottomSpace = useBottomSpace(16, 16);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [accepting, setAccepting] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setError('');
      setData(await consultationRequest(`/api/consultations/${consultationId}`));
    } catch (err) {
      setError(err.message);
    }
  }, [consultationId]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  if (!data) {
    return (
      <View style={styles.caseDetailsBox}>
        <ScreenHeader title={t('Case details')} />
        <ListState loading={!error} error={error} onRetry={load} />
      </View>
    );
  }

  const { consultation, otherCases, vaccinations = [] } = data;
  const role = Number(consultation.vet_id) === Number(getProfile().userId) ? 'vet' : 'farmer';
  const partner = partnerOf(consultation, role);
  const record = parseRecord(consultation.ai_record_data);
  const pending = isPending(consultation);
  const active = isActive(consultation);
  const closed = consultation.status === 'completed';
  const goBack = () => navigation.goBack();

  const accept = async () => {
    setAccepting(true);
    try {
      const result = await acceptRequest(consultation.id);
      navigation.goBack();
      openCase(navigation, { ...consultation, ...result.consultation }, role);
    } catch (err) {
      showError(err);
      void load();
    } finally {
      setAccepting(false);
    }
  };

  return (
    <View style={styles.caseDetailsBox}>
      <ScreenHeader title={t('Case details')} />
      <ScrollView contentContainerStyle={[styles.pageContent, bottomSpace]}>
        <Section>
          <View style={styles.person}>
            <Avatar name={partner.name} large />
            <View style={styles.personText}>
              <Text style={[styles.name, styles.mainText]}>{partner.name}</Text>
              {!!partner.detail && <Text style={styles.personDetail}>{partner.detail}</Text>}
            </View>
            <StatusPill status={consultation.status} />
          </View>
          {pending && role === 'farmer' && (
            <Text style={styles.hint}>
              {t('Waiting for the doctor to accept. Chat and calls open after that.')}
            </Text>
          )}
          {active && !!partner.phone && (
            <ActionButton
              kind="secondary"
              icon="phone"
              label={partner.phone}
              onPress={() => { Linking.openURL(`tel:${partner.phone}`).catch(() => {}); }}
              style={styles.phone}
            />
          )}
        </Section>

        <Section title={t('Problem')}>
          <Text style={[styles.reason, styles.mainText]}>{consultation.reason}</Text>
          <InfoLine label={t('Type')} value={t(describeType(consultation.type).label)} />
          <InfoLine label={t('Visit time')} value={formatVisitTime(consultation.appointment_at)} />
          <InfoLine label={t('Requested on')} value={formatDate(consultation.created_at)} />
        </Section>

        {record && <ScanRow record={record} onPress={() => setScanOpen(true)} style={styles.scan} />}
        <CaseResult consultation={consultation} />

        <View style={styles.actions}>
          {(active || closed) && (
            <ActionButton
              label={active ? t('Open chat') : t('View chat')}
              icon="message-square"
              kind={active ? 'primary' : 'secondary'}
              onPress={() => openCase(navigation, consultation, role)}
            />
          )}
          {pending && role === 'vet' && (
            <>
              <ActionButton label={t('Accept')} busy={accepting} onPress={accept} />
              <ActionButton kind="danger" label={t('Decline')} onPress={() => confirmDecline(consultation.id, goBack)} />
            </>
          )}
          {pending && role === 'farmer' && (
            <ActionButton kind="danger" label={t('Cancel request')} onPress={() => confirmCancel(consultation.id, goBack)} />
          )}
          {closed && role === 'farmer' && (
            <ActionButton
              label={t('Request follow-up')}
              onPress={() => confirmFollowUp(consultation, () => navigation.navigate('MyConsultations'))}
            />
          )}
          {!isOpen(consultation) && (
            <ActionButton kind="danger" label={t('Remove from my list')} onPress={() => confirmRemove(consultation.id, goBack)} />
          )}
        </View>

        {vaccinations.length > 0 && (
          <Section title={t('Vaccination history')} style={styles.history}>
            {vaccinations.map((item) => <VaccinationCard key={item.id} item={item} role={role} plain />)}
          </Section>
        )}

        {otherCases.length > 0 && (
          <>
            <Text style={[styles.heading, styles.mainText]}>{t('Other cases with this person')}</Text>
            {otherCases.map((item) => (
              <CaseRow
                key={item.id}
                item={item}
                role={role}
                onPress={() => navigation.push('ConsultationDetails', { consultationId: item.id })}
              />
            ))}
          </>
        )}
      </ScrollView>
      <AiScanDetailsModal
        visible={scanOpen}
        attachedAiRecord={record}
        onClose={() => setScanOpen(false)}
      />
    </View>
  );
}
