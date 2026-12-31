import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, AppState, NativeModules } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import SettingsRow from './SettingsRow';
import SettingsSwitch from './SettingsSwitch';
import { fetchNotificationPreferences, saveNotificationPreferences } from '../../services/notificationService';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';

const { CallSupport } = NativeModules;

/** Turns the account's notifications on or off. Shows what the server has saved, which counts on every phone. */
export default function NotificationsRow() {
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState(null); // Null until the server has answered
  const [busy, setBusy] = useState(true);
  const [ringsWhenLocked, setRingsWhenLocked] = useState(true);

  const load = useCallback(async () => {
    setBusy(true);
    const preferences = await fetchNotificationPreferences();
    if (preferences) setEnabled(preferences.enabled !== false);
    setBusy(false);
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    const checkCalls = async () => setRingsWhenLocked(await CallSupport.canUseLockScreen());
    void checkCalls();
    // Also after coming back from the phone's settings
    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') void checkCalls(); });
    return () => appState.remove();
  }, [load]));

  const change = async (value) => {
    setEnabled(value);
    setBusy(true); // One change at a time, so that the last one counts
    const saved = await saveNotificationPreferences({ enabled: value });
    setBusy(false);
    if (saved) return;
    setEnabled(!value);
    Alert.alert(t('Error'), t('Please check your internet connection and try again.'));
  };

  const row = { icon: 'bell', title: t('Notifications') };
  if (enabled !== null) {
    return (
      <>
        <SettingsRow {...row} right={<SettingsSwitch value={enabled} onValueChange={change} disabled={busy} />} />
        {enabled && !ringsWhenLocked && (
          <SettingsRow
            icon="phone-incoming"
            title={t('Calls on the lock screen')}
            value={t('Off. Tap to allow.')}
            onPress={() => CallSupport.openLockScreenSettings()}
          />
        )}
      </>
    );
  }
  if (busy) return <SettingsRow {...row} right={<ActivityIndicator color={colors.primary} />} />;
  return <SettingsRow {...row} value={t('Try again')} onPress={load} />;
}
