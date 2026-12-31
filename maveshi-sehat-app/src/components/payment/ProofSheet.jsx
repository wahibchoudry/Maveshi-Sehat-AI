import React, { useEffect, useState } from 'react';
import { Alert, Clipboard, TouchableOpacity, View } from 'react-native';
import { Text } from '../common/Text';
import Feather from 'react-native-vector-icons/Feather';
import BottomSheet from '../common/BottomSheet';
import { FieldLabel, TextField } from '../common/FormParts';
import PhotoPicker from '../common/PhotoPicker';
import { ActionButton } from '../consultation/CaseParts';
import { consultationRequest as request } from '../../utils/consultations';
import { formatPrice } from '../../utils/plans';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/ProofSheetStyles';

const JAZZCASH_NUMBER = '03054758667';
const JAZZCASH_TITLE = 'Maveshi Sehat Official';

/** Payment by hand: the farmer sends the money in JazzCash and uploads the receipt, which an admin approves. */
export default function ProofSheet({ visible, plan, phone, onClose, onSent }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const [senderPhone, setSenderPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setSenderPhone(phone || '');
    setTransactionId('');
    setReceipt(null);
    setError('');
  }, [visible, phone]);

  useEffect(() => setError(''), [senderPhone, transactionId, receipt]);

  const copyNumber = () => {
    Clipboard.setString(JAZZCASH_NUMBER);
    Alert.alert(t('Copied!'), `${t('JazzCash Number')} ${JAZZCASH_NUMBER} ${t('copied to clipboard.')}`);
  };

  const send = async () => {
    if (!senderPhone.trim() || !transactionId.trim() || !receipt) {
      setError(t('Please fill in every field and add the receipt.'));
      return;
    }
    setError('');
    setSending(true);
    try {
      await request('/api/subscriptions/submit-proof', 'POST', {
        planType: plan.id,
        senderPhone: senderPhone.trim(),
        transactionId: transactionId.trim(),
        proofImageBase64: receipt.base64
      });
      onSent();
    } catch (err) {
      setError(t(err.message));
    } finally {
      setSending(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      title={t('JazzCash Payment')}
      subtitle={`${t(plan.name)} · ${formatPrice(plan.price)}`}
      onClose={onClose}
      footer={<ActionButton label={t('Submit Payment Proof')} busy={sending} onPress={send} />}
    >
      <TouchableOpacity
        style={styles.account}
        onPress={copyNumber}
        accessibilityRole="button"
      >
        <View style={styles.accountText}>
          <Text style={styles.sendTheMoneyText}>{t('Send the money to')}</Text>
          <Text style={styles.number}>{JAZZCASH_NUMBER}</Text>
          <Text style={styles.sendTheMoneyText}>{JAZZCASH_TITLE}</Text>
        </View>
        <Feather name="copy" size={20} color={colors.primary} />
      </TouchableOpacity>
      <FieldLabel>{t('Sender JazzCash Phone Number')}</FieldLabel>
      <TextField value={senderPhone} onChangeText={setSenderPhone} keyboardType="phone-pad" placeholder="03001234567" />
      <FieldLabel>{t('Transaction ID (TID)')}</FieldLabel>
      <TextField value={transactionId} onChangeText={setTransactionId} placeholder="01847583920" />
      <FieldLabel>{t('Payment Receipt Screenshot')}</FieldLabel>
      <PhotoPicker photo={receipt} onChange={setReceipt} disabled={sending} />
      {!!error && <Text style={styles.error}>{error}</Text>}
    </BottomSheet>
  );
}
