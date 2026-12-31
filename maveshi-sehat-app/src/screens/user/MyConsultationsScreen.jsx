import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ScreenHeader from '../../components/common/ScreenHeader';
import { ActionButton, CaseRow, ListState } from '../../components/consultation/CaseParts';
import useConsultations from '../../hooks/useConsultations';
import { isOpen, openCase } from '../../utils/consultations';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/MyConsultationsScreenStyles';
import useBottomSpace from '../../hooks/useBottomSpace';
import FilterTabs from '../../components/common/FilterTabs';

/** The farmer's cases with every doctor, in one list. */
export default function MyConsultationsScreen() {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const { colors } = useTheme();
  const bottomSpace = useBottomSpace(16);
  const { items, loading, refreshing, error, refresh } = useConsultations('farmer');
  const [tab, setTab] = useState('active');

  const active = items.filter(isOpen);
  const shown = tab === 'active' ? active : items.filter((item) => !isOpen(item));

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Consultations')} />
      <FilterTabs
        value={tab}
        onChange={setTab}
        tabs={[{ id: 'active', label: t('Active'), count: active.length || undefined }, { id: 'history', label: t('Past') }]}
      />
      <FlatList
        data={shown}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => <CaseRow item={item} role="farmer" onPress={() => openCase(navigation, item, 'farmer')} />}
        contentContainerStyle={styles.list}
        refreshing={refreshing}
        onRefresh={refresh}
        ListEmptyComponent={(
          <ListState
            loading={loading}
            error={error}
            onRetry={refresh}
            title={tab === 'active' ? t('No active consultations') : t('No past consultations')}
            text={tab === 'active' ? t('Describe the problem to a verified doctor and get advice by chat, call or farm visit.') : ''}
          />
        )}
      />
      <View style={[styles.footer, bottomSpace]}>
        <ActionButton label={t('New consultation')} icon="plus" onPress={() => navigation.navigate('VeterinariansList')} />
      </View>
    </View>
  );
}
