import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Pill from '../common/Pill';
import SettingsRow from '../common/SettingsRow';
import useAccountSides from '../../hooks/useAccountSides';
import { openSide } from '../../utils/accountSides';
import { showError } from '../../utils/consultations';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';

export const APPLICATION_STATES = {
  pending: { label: 'Under review', tone: 'amber' },
  info_requested: { label: 'Information needed', tone: 'amber' },
  rejected: { label: 'Not approved', tone: 'red' },
  removed: { label: 'Removed', tone: 'grey' }
};

/** Settings card that opens the other side of the account, or the application for the vet side. */
export default function OtherSideRow({ side, style }) {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { sides } = useAccountSides();
  const [switching, setSwitching] = useState(false);

  const switchTo = async (other) => {
    if (switching) return;
    setSwitching(true);
    try {
      await openSide(navigation, other);
    } catch (err) {
      showError(err);
      setSwitching(false);
    }
  };

  const busy = switching && <ActivityIndicator size="small" color={colors.primary} />;
  if (side === 'vet') {
    return (
      <View style={style}>
        <SettingsRow
          last
          icon="repeat"
          title={t('Switch to farmer')}
          value={t('Your own animals, scans and orders')}
          onPress={() => switchTo('farmer')}
          right={busy}
        />
      </View>
    );
  }
  if (!sides) return null;
  if (sides.isVet) {
    return (
      <View style={style}>
        <SettingsRow
          last
          icon="repeat"
          title={t('Switch to vet')}
          value={t('Your patients and consultations')}
          onPress={() => switchTo('vet')}
          right={busy}
        />
      </View>
    );
  }
  const state = APPLICATION_STATES[sides.application?.status];
  return (
    <View style={style}>
      <SettingsRow
        last
        icon="award"
        title={state ? t('Vet application') : t('Become a vet')}
        value={state ? null : t('For licensed veterinarians')}
        onPress={() => navigation.navigate('VetApplication')}
        right={state && <Pill label={t(state.label)} tone={state.tone} />}
      />
    </View>
  );
}
