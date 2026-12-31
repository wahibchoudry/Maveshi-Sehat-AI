import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '../common/Text';
import { useNavigation } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ActionButton } from '../consultation/CaseParts';
import { isPaymentUnderReview } from '../../hooks/useSubscription';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/ScanStartStyles';

const FEW_SCANS = 3;

/** First step of a scan: take or choose a photo. The plan is mentioned only when the free scans are running out. */
export default function ScanStart({ subscription, onCamera, onGallery }) {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const { colors } = useTheme();
  const limited = !!subscription && !subscription.isUnlimited;
  const left = subscription?.scansRemaining;
  const underReview = isPaymentUnderReview(subscription);
  const openPlans = () => navigation.navigate('Subscription');

  if (limited && left <= 0) {
    return (
      <View style={styles.center}>
        <View style={[styles.circle, styles.startCircle]}>
          <Feather name={underReview ? 'clock' : 'lock'} size={40} color={colors.accentAmber} />
        </View>
        <Text style={styles.title}>
          {underReview ? t('Payment Under Review') : t('You have used all your free scans')}
        </Text>
        <Text style={styles.text}>
          {underReview
            ? t('You can scan again as soon as your payment is approved.')
            : t('Subscribe to scan as many animals as you need.')}
        </Text>
        <ActionButton
          kind={underReview ? 'secondary' : 'primary'}
          label={underReview ? t('View Status') : t('See plans')}
          onPress={openPlans}
          style={styles.button}
        />
      </View>
    );
  }

  return (
    <View style={styles.center}>
      <View style={[styles.circle, styles.lockedCircle]}>
        <MaterialCommunityIcons name="line-scan" size={48} color={colors.primary} />
      </View>
      <Text style={styles.title}>{t('Check your animal for disease')}</Text>
      <Text style={styles.text}>
        {t('Take a clear photo of the affected part of a cow, buffalo or goat, in good light.')}
      </Text>
      <ActionButton icon="camera" label={t('Take Photo')} onPress={onCamera} style={styles.button} />
      <ActionButton kind="secondary" icon="image" label={t('From Gallery')} onPress={onGallery} style={styles.second} />
      {limited && left <= FEW_SCANS && (
        <TouchableOpacity style={styles.plan} onPress={openPlans} accessibilityRole="link">
          <Text style={styles.freeScansLeftText}>
            {t('Free scans left')}: {left} · <Text style={styles.link}>{t('See plans')}</Text>
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
