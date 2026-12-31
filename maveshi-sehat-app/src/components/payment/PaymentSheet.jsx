import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, View } from 'react-native';
import { Text } from '../common/Text';
import Feather from 'react-native-vector-icons/Feather';
import BottomSheet from '../common/BottomSheet';
import { ChoiceButtons, FieldLabel, TextField } from '../common/FormParts';
import { ActionButton } from '../consultation/CaseParts';
import { consultationRequest as request } from '../../utils/consultations';
import { formatPrice } from '../../utils/plans';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/PaymentSheetStyles';

const CHECK_EVERY_MS = 4000;

const PROBLEMS = {
  failed: 'The payment did not go through. No money was taken. You can try again.',
  expired: 'The payment request has expired. Please try again.'
};

function Message({ icon, color, title, text }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.message}>
      {icon ? <Feather name={icon} size={44} color={color} /> : <ActivityIndicator size="large" color={colors.primary} />}
      <Text style={styles.messageTitle}>{title}</Text>
      <Text style={[styles.messageText, styles.mutedText]}>{text}</Text>
    </View>
  );
}

/** Pays for a plan online: the farmer approves a request in JazzCash or Easypaisa, or pays by card in the browser. */
export default function PaymentSheet({ visible, plan, testMode, phone, onClose, onPaid, onUploadProof }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const [method, setMethod] = useState('wallet');
  const [account, setAccount] = useState('');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [payment, setPayment] = useState(null);
  const checking = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setMethod('wallet');
    setAccount(phone || '');
    setError('');
    setPayment(null);
  }, [visible, phone]);

  const waiting = payment?.status === 'pending';
  const paymentId = payment?.id;

  const check = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      const latest = await request(`/api/payments/${paymentId}`);
      if (latest.status === 'paid') onPaid();
      setPayment((current) => (current?.id === latest.id ? { ...current, status: latest.status } : current));
    } catch {
      // No connection for a moment: the next check tries again
    } finally {
      checking.current = false;
    }
  }, [paymentId, onPaid]);

  useEffect(() => {
    if (!visible || !waiting) return undefined;
    const timer = setInterval(check, CHECK_EVERY_MS);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      clearInterval(timer);
      appState.remove();
    };
  }, [visible, waiting, check]);

  const openCheckout = (url) => Linking.openURL(url).catch(() => setError(t('The payment page could not be opened.')));

  const pay = async () => {
    if (method === 'wallet' && !account.trim()) {
      setError(t('Please enter a valid mobile number or IBAN.'));
      return;
    }
    setStarting(true);
    setError('');
    try {
      const started = await request('/api/payments/subscription', 'POST', { plan: plan.id, method, account: account.trim() });
      setPayment(started);
      if (started.checkoutUrl) await openCheckout(started.checkoutUrl);
    } catch (err) {
      setError(t(err.message));
    } finally {
      setStarting(false);
    }
  };

  const problem = PROBLEMS[payment?.status];

  const footer = () => {
    if (payment?.status === 'paid') return <ActionButton label={t('Done')} onPress={onClose} />;
    if (problem) return <ActionButton label={t('Try again')} onPress={() => setPayment(null)} />;
    if (waiting) {
      return (
        <View style={styles.buttons}>
          {payment.checkoutUrl && <ActionButton label={t('Open payment page again')} onPress={() => openCheckout(payment.checkoutUrl)} />}
          <ActionButton kind="secondary" label={t('Pay another way')} onPress={() => setPayment(null)} />
        </View>
      );
    }
    return (
      <View style={styles.buttons}>
        <ActionButton label={`${t('Pay')} ${formatPrice(plan.price)}`} busy={starting} onPress={pay} />
        <ActionButton kind="secondary" label={t('Upload payment proof instead')} disabled={starting} onPress={onUploadProof} />
      </View>
    );
  };

  const body = () => {
    if (payment?.status === 'paid') {
      return <Message icon="check-circle" color={colors.primary} title={t('Payment received')} text={`${t('Unlimited disease scans')} · ${plan.days} ${t('days')}`} />;
    }
    if (problem) return <Message icon="alert-circle" color={colors.accentRed} title={t('Payment not completed')} text={t(problem)} />;
    if (waiting) {
      return payment.method === 'card'
        ? <Message title={t('Waiting for your payment')} text={t('Finish paying in your browser, then come back here.')} />
        : <Message title={t('Approve the request')} text={t('Open your JazzCash, Easypaisa or bank app and approve the payment request. It is valid for 15 minutes.')} />;
    }
    return (
      <>
        <FieldLabel>{t('How would you like to pay?')}</FieldLabel>
        <ChoiceButtons
          stacked
          value={method}
          onChange={(value) => {
            setMethod(value);
            setError('');
          }}
          options={[
            { value: 'wallet', label: t('JazzCash / Easypaisa') },
            { value: 'card', label: t('Debit or credit card') }
          ]}
        />
        {method === 'wallet' ? (
          <>
            <FieldLabel>{t('Mobile number or IBAN')}</FieldLabel>
            <TextField
              value={account}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="03001234567"
              onChangeText={(text) => {
                setAccount(text);
                setError('');
              }}
            />
            <Text style={[styles.hint, styles.mutedText]}>
              {t('Use the number registered as your Raast ID. If it is not registered, enter the IBAN shown in your JazzCash or Easypaisa app.')}
            </Text>
          </>
        ) : (
          <Text style={[styles.hint, styles.mutedText]}>
            {t('A secure Safepay page opens in your browser. We never see your card details.')}
          </Text>
        )}
      </>
    );
  };

  return (
    <BottomSheet visible={visible} title={t(plan.name)} subtitle={`${formatPrice(plan.price)} · ${plan.days} ${t('days')}`} onClose={onClose} footer={footer()}>
      {testMode && (
        <Text style={styles.test}>
          {t('Test mode: no real money is taken.')}
        </Text>
      )}
      {body()}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </BottomSheet>
  );
}
