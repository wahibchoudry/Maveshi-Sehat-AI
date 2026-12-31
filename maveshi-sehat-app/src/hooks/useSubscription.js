import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getProfile } from '../utils/profileStore';
import { consultationRequest as request, formatDate } from '../utils/consultations';
import { planName } from '../utils/plans';
import { t } from '../utils/translate';

export const fetchSubscription = () => request(`/api/subscriptions/status/${getProfile().userId}`);

export const isPaymentUnderReview = (subscription) =>
  subscription?.subscriptionStatus === 'pending_approval' || !!subscription?.hasPendingProof;

/** The plan in one line, for example "Free plan · 7 scans left". */
export const describePlan = (subscription) => {
  if (!subscription) return '';
  if (subscription.subscriptionStatus === 'lifetime') return t('Lifetime plan');
  if (subscription.isUnlimited) return `${t(planName(subscription.subscriptionPlan))} · ${t('Valid until')} ${formatDate(subscription.expiresAt)}`;
  if (isPaymentUnderReview(subscription)) return t('Payment Under Review');
  return `${t('Free plan')} · ${subscription.scansRemaining} ${t('scans left')}`;
};

/** The farmer's plan and scans left, loaded again whenever the screen is opened. Null until known. */
export default function useSubscription() {
  const [subscription, setSubscription] = useState(null);

  useFocusEffect(useCallback(() => {
    let current = true;
    fetchSubscription()
      .then((data) => { if (current) setSubscription(data); })
      .catch(() => {}); // The server checks the limit again on every scan
    return () => { current = false; };
  }, []));

  return [subscription, setSubscription];
}
