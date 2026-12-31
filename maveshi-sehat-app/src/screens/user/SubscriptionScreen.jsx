import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from '../../components/common/Text';
import DirectionIcon from '../../components/common/DirectionIcon';
import Feather from 'react-native-vector-icons/Feather';
import ScreenHeader from '../../components/common/ScreenHeader';
import { Section } from '../../components/consultation/CaseInfo';
import { ActionButton, ListState } from '../../components/consultation/CaseParts';
import Pill from '../../components/common/Pill';
import PaymentSheet from '../../components/payment/PaymentSheet';
import ProofSheet from '../../components/payment/ProofSheet';
import { fetchSubscription, isPaymentUnderReview } from '../../hooks/useSubscription';
import { consultationRequest as request, formatDate } from '../../utils/consultations';
import { FREE_PLAN, formatPrice, planName, plansOnSale } from '../../utils/plans';
import { getProfile } from '../../utils/profileStore';
import { openSupportPhone, openSupportWhatsApp } from '../../utils/support';
import { useTheme } from '../../utils/themeContext';
import { t, useTranslation } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/SubscriptionScreenStyles';
import useBottomSpace from '../../hooks/useBottomSpace';
import { percentWidth } from '../../styles/toneStyles';

/** What the farmer has now. */
function CurrentPlan({ subscription }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const { subscriptionStatus, subscriptionPlan, isUnlimited, scansUsed, maxFreeScans, expiresAt } = subscription;
  const underReview = isPaymentUnderReview(subscription);
  const paidPlan = subscriptionStatus === 'lifetime' ? t('Lifetime plan') : t(planName(subscriptionPlan));
  const used = Math.min(scansUsed, maxFreeScans);

  return (
    <Section>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={[styles.label, styles.mutedText]}>{t('Your plan')}</Text>
          <Text style={[styles.plan, styles.mainText]}>{isUnlimited ? paidPlan : t('Free plan')}</Text>
        </View>
        {isUnlimited && <Pill label={t('Active')} tone="green" />}
        {!isUnlimited && underReview && <Pill label={t('Payment Under Review')} tone="amber" />}
      </View>
      {isUnlimited ? (
        <Text style={[styles.text, styles.mutedText]}>
          {expiresAt ? `${t('Unlimited disease scans')} · ${t('Valid until')} ${formatDate(expiresAt)}` : t('Unlimited disease scans')}
        </Text>
      ) : (
        <>
          <View style={styles.track}>
            <View style={[styles.bar, used >= maxFreeScans ? styles.barFull : styles.barFill, percentWidth((used / maxFreeScans) * 100)]}
            />
          </View>
          <Text style={[styles.text, styles.mutedText]}>{t('Free scans used')}: {used} / {maxFreeScans}</Text>
        </>
      )}
      {underReview && (
        <Text style={[styles.text, styles.mutedText]}>
          {isUnlimited
            ? t('Your new payment is under review. The extra time is added when it is approved.')
            : t('We will unlock your scans as soon as the payment is approved.')}
        </Text>
      )}
    </Section>
  );
}

/** A plan with its price and what it includes. `children` is the button below. */
function PlanCard({ plan, badge, highlighted, children }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <Section style={highlighted && styles.recommendedPlan}>
      <View style={styles.row}>
        <Text style={[styles.plan, styles.grow, styles.mainText]}>{t(plan.name)}</Text>
        {!!badge && <Pill label={badge} tone="green" />}
      </View>
      <Text style={[styles.price, styles.mainText]}>
        {formatPrice(plan.price)}
        {!!plan.days && <Text style={[styles.period, styles.mutedText]}> / {plan.days} {t('days')}</Text>}
      </Text>
      <View style={styles.features}>
        {plan.features.map((feature) => (
          <View key={feature} style={styles.feature}>
            <Feather name="check" size={18} color={colors.primary} />
            <Text style={[styles.featureText, styles.mainText]}>{t(feature)}</Text>
          </View>
        ))}
      </View>
      {children}
    </Section>
  );
}

/** The farmer's plan and how to pay for more scans. Opened from the profile, and from the scan page when free scans run low. */
export default function SubscriptionScreen() {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const bottomSpace = useBottomSpace(0, 16);
  useTranslation(); // Shows the page again when the language or a translation changes
  const { phone } = getProfile();
  const [subscription, setSubscription] = useState(null);
  const [online, setOnline] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [chosenId, setChosenId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      // First, because it also settles a payment made just before the app was closed
      setOnline(await request('/api/payments/options').catch(() => null));
      setSubscription(await fetchSubscription());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const contactAdmin = () => Alert.alert(t('Lifetime plan'), t('How would you like to contact us?'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Phone Call'), onPress: openSupportPhone },
    { text: t('WhatsApp'), onPress: () => openSupportWhatsApp('Assalam-o-Alaikum, I am inquiring about the Maveshi Sehat Lifetime Subscription Plan.') }
  ]);

  const plans = plansOnSale(online?.plans);
  const chosen = plans.find(({ id }) => id === chosenId) || plans[0];
  const monthly = plans.find(({ id }) => id === 'monthly_300');
  // Hidden while a payment is under review, so nobody pays twice
  const canPay = !!subscription && subscription.subscriptionStatus !== 'lifetime' && !isPaymentUnderReview(subscription);
  // The server decides: while a plan is running, only a longer one can be bought until it is nearly over
  const buyable = plans.filter(({ id }) => (subscription?.buyablePlans ? subscription.buyablePlans.includes(id) : !subscription?.isUnlimited));
  const canRenew = buyable.some(({ id }) => id === subscription?.subscriptionPlan);

  const heading = () => {
    if (!subscription.isUnlimited) return t('Choose a plan');
    return canRenew ? t('Renew your plan') : t('Upgrade your plan');
  };

  const savingOf = (plan) => (monthly && plan.days > 360 ? monthly.price * 12 - plan.price : 0);
  const choose = (plan) => {
    setChosenId(plan.id);
    setSheet(online?.available ? 'pay' : 'proof');
  };

  return (
    <View style={[styles.grow, styles.screen]}>
      <ScreenHeader title={t('Subscription')} />
      <ScrollView
        contentContainerStyle={[styles.content, bottomSpace]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {!subscription && <ListState loading={!error} error={error} onRetry={load} />}
        {subscription && <CurrentPlan subscription={subscription} />}
        {canPay && (
          <>
            {subscription.isUnlimited && !canRenew && !!subscription.renewFrom && (
              <Text style={[styles.note, styles.mutedText]}>
                {t('You do not need to pay again now. You can renew from')} {formatDate(subscription.renewFrom)}.
              </Text>
            )}
            {buyable.length > 0 && <Text style={[styles.heading, styles.mainText]}>{heading()}</Text>}
            {subscription.isUnlimited && buyable.length > 0 && (
              <Text style={[styles.note, styles.mutedText]}>{t('Your remaining days are kept and added to the new plan.')}</Text>
            )}
            {buyable.map((plan) => {
              const saving = savingOf(plan);
              return (
                <PlanCard key={plan.id} plan={plan} highlighted={saving > 0} badge={saving > 0 ? `${t('Save')} ${formatPrice(saving)}` : ''}>
                  <ActionButton
                    kind={saving > 0 ? 'primary' : 'secondary'}
                    label={`${t('Pay')} ${formatPrice(plan.price)}`}
                    onPress={() => choose(plan)}
                    style={styles.pay}
                  />
                </PlanCard>
              );
            })}
            {!subscription.isUnlimited && <PlanCard plan={FREE_PLAN} badge={t('Your plan')} />}
            <TouchableOpacity style={styles.lifetime} onPress={contactAdmin} accessibilityRole="button">
              <Text style={[styles.lifetimeText, styles.mutedText]}>{t('Need a lifetime plan? Contact us')}</Text>
              <DirectionIcon name="chevron-right" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      <PaymentSheet
        visible={sheet === 'pay'}
        plan={chosen}
        testMode={online?.testMode}
        phone={phone}
        onClose={() => setSheet(null)}
        onPaid={load}
        onUploadProof={() => setSheet('proof')}
      />
      <ProofSheet
        visible={sheet === 'proof'}
        plan={chosen}
        phone={phone}
        onClose={() => setSheet(null)}
        onSent={() => {
          setSheet(null);
          Alert.alert(t('Payment Proof Submitted!'), t('We will unlock your scans as soon as the payment is approved.'));
          void load();
        }}
      />
    </View>
  );
}
