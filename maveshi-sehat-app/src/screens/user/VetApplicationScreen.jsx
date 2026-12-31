import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { Text } from '../../components/common/Text';
import ScreenHeader from '../../components/common/ScreenHeader';
import KeyboardPadding from '../../components/common/KeyboardPadding';
import Pill from '../../components/common/Pill';
import { ActionButton, ListState } from '../../components/consultation/CaseParts';
import { APPLICATION_STATES } from '../../components/account/OtherSideRow';
import VetDetailsFields from '../../components/account/VetDetailsFields';
import useAccountSides from '../../hooks/useAccountSides';
import useBottomSpace from '../../hooks/useBottomSpace';
import useStyles from '../../hooks/useStyles';
import useVetDetails from '../../hooks/useVetDetails';
import { openSide, sendVetApplication } from '../../utils/accountSides';
import { showError } from '../../utils/consultations';
import { t, useTranslation } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/VetApplicationScreenStyles';

const EXPLANATIONS = {
  pending: 'The administrator is checking your licence and CNIC. We will notify you. Until then you can use the app as before.',
  info_requested: 'The administrator needs something more from you. Correct the details below and send them again.',
  rejected: 'Your application was not approved. You can correct the details below and apply again.',
  removed: 'Your vet access was removed. You can still use the farmer side. Contact support if this is a mistake.'
};

/** A farmer applies for the vet side of the account, and sees how far the application is. */
export default function VetApplicationScreen() {
  useTranslation(); // Shows the screen again when the language changes
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const navigation = useNavigation();
  const bottomSpace = useBottomSpace(24, 24);
  const { sides, setSides, error, reload } = useAccountSides();
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState(false);
  const form = useVetDetails(setProblem);
  const application = sides?.application;
  const status = application?.status;

  // Someone who applies again only has to change what was wrong
  useEffect(() => {
    if (!['rejected', 'info_requested'].includes(status)) return;
    const { pvmcNumber, cnic, specialization, experienceYears, licenseDocumentUrl, cnicDocumentUrl } = application;
    form.change({ pvmcNumber, cnic, specialization, experienceYears: String(experienceYears ?? ''), licenseDocumentUrl, cnicDocumentUrl });
  }, [status]);

  const send = async () => {
    const found = form.findProblem();
    setProblem(found || '');
    if (found) return;
    setSending(true);
    try {
      setSides(await sendVetApplication(form.details));
      Alert.alert(t('Application sent'), t(EXPLANATIONS.pending));
    } catch (err) {
      setProblem(err.message);
    } finally {
      setSending(false);
    }
  };

  const renderStatus = () => (
    <View style={styles.card}>
      <View style={styles.statusRow}>
        <Text style={styles.cardTitle}>{t('Vet application')}</Text>
        <Pill label={t(APPLICATION_STATES[status].label)} tone={APPLICATION_STATES[status].tone} />
      </View>
      <Text style={styles.text}>{t(EXPLANATIONS[status])}</Text>
      {!!application.message && (
        <View style={styles.message}>
          <Text style={styles.messageTitle}>{t('Message from the administrator')}</Text>
          <Text style={styles.text}>{application.message}</Text>
        </View>
      )}
    </View>
  );

  const renderForm = () => (
    <View style={styles.card}>
      {!status && (
        <>
          <Text style={styles.cardTitle}>{t('Work as a vet with the same account')}</Text>
          <Text style={styles.text}>
            {t('If you are a licensed veterinarian, add your details below. After approval you can switch between both sides in your profile.')}
          </Text>
        </>
      )}
      <VetDetailsFields form={form} />
      {!!problem && (
        <View style={styles.errorContainer}>
          <Feather name="alert-circle" size={16} color={colors.accentRed} />
          <Text style={styles.errorText}>{t(problem)}</Text>
        </View>
      )}
      <ActionButton label={t('Send application')} onPress={send} busy={sending} disabled={!!form.uploading} style={styles.send} />
    </View>
  );

  const renderContent = () => {
    if (!sides) return <ListState loading={!error} error={error} onRetry={reload} />;
    if (sides.isVet) {
      return (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('You are a verified vet')}</Text>
          <Text style={styles.text}>{t('You can switch between both sides in your profile.')}</Text>
          <ActionButton
            icon="repeat"
            label={t('Switch to vet')}
            onPress={() => { openSide(navigation, 'vet').catch(showError); }}
            style={styles.send}
          />
        </View>
      );
    }
    return (
      <>
        {!!status && renderStatus()}
        {!['pending', 'removed'].includes(status) && renderForm()}
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={status ? t('Vet application') : t('Become a vet')} />
      <KeyboardPadding style={styles.fill}>
        <ScrollView contentContainerStyle={[styles.content, bottomSpace]} keyboardShouldPersistTaps="handled">
          {renderContent()}
        </ScrollView>
      </KeyboardPadding>
    </View>
  );
}
