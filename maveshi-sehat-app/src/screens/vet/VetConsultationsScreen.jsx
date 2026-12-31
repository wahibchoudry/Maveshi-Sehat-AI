import React, { useEffect, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenHeader from '../../components/common/ScreenHeader';
import VetBottomNav from '../../components/common/VetBottomNav';
import { ActionButton, CaseRow, ListState } from '../../components/consultation/CaseParts';
import useConsultations from '../../hooks/useConsultations';
import { acceptRequest, confirmDecline, isActive, isOpen, isPending, openCase, showError } from '../../utils/consultations';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VetConsultationsScreenStyles';
import FilterTabs from '../../components/common/FilterTabs';
import SearchBox from '../../components/common/SearchBox';

const TABS = [
  { key: 'requests', label: 'Requests', filter: isPending, empty: 'No new requests' },
  { key: 'active', label: 'Active', filter: isActive, empty: 'No active consultations' },
  { key: 'history', label: 'Past', filter: (item) => !isOpen(item), empty: 'No past consultations' }
];

/** The doctor's cases: new requests first, then active and closed ones. */
export default function VetConsultationsScreen() {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const { colors } = useTheme();
  const { items, loading, refreshing, error, refresh, reload } = useConsultations('vet');
  const [tab, setTab] = useState(route.params?.tab || 'requests');
  const [search, setSearch] = useState('');
  const [acceptingId, setAcceptingId] = useState(null);

  // Open on the active cases when there is no request waiting
  const tabChosenRef = useRef(!!route.params?.tab);
  useEffect(() => {
    if (loading || tabChosenRef.current) return;
    tabChosenRef.current = true;
    if (!items.some(isPending)) setTab('active');
  }, [loading, items]);

  const accept = async (item) => {
    setAcceptingId(item.id);
    try {
      const { consultation } = await acceptRequest(item.id);
      setTab('active');
      openCase(navigation, { ...item, ...consultation }, 'vet');
    } catch (err) {
      showError(err);
      void reload();
    } finally {
      setAcceptingId(null);
    }
  };

  const current = TABS.find(({ key }) => key === tab);
  const words = search.trim().toLowerCase();
  const shown = items.filter(current.filter).filter((item) => (
    !words || `${item.farmer_name} ${item.reason}`.toLowerCase().includes(words)
  ));

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Consultations')} back={false}>
        {items.length > 5 && <SearchBox value={search} onChange={setSearch} placeholder={t('Search farmer or problem')} />}
      </ScreenHeader>
      <FilterTabs
        value={tab}
        onChange={(key) => {
          tabChosenRef.current = true;
          setTab(key);
        }}
        tabs={TABS.map(({ key, label, filter }) => ({
          id: key, label: t(label), count: key === 'history' ? undefined : items.filter(filter).length || undefined
        }))}
      />
      <FlatList
        data={shown}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        refreshing={refreshing}
        onRefresh={refresh}
        renderItem={({ item }) => (
          <CaseRow item={item} role="vet" onPress={() => openCase(navigation, item, 'vet')}>
            {isPending(item) && (
              <View style={styles.actions}>
                <ActionButton kind="danger" label={t('Decline')} onPress={() => confirmDecline(item.id, reload)} style={styles.action} />
                <ActionButton label={t('Accept')} busy={acceptingId === item.id} onPress={() => accept(item)} style={styles.action} />
              </View>
            )}
          </CaseRow>
        )}
        ListEmptyComponent={(
          <ListState
            loading={loading}
            error={error}
            onRetry={refresh}
            title={words ? t('Nothing found') : t(current.empty)}
          />
        )}
      />
      <VetBottomNav active="VetConsultations" assistant />
    </View>
  );
}
