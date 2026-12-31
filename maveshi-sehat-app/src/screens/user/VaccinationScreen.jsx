import React, { useCallback, useState } from 'react';
import { Alert, FlatList, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from '../../components/common/Text';
import ScreenHeader from '../../components/common/ScreenHeader';
import HeaderButton from '../../components/common/HeaderButton';
import FilterTabs from '../../components/common/FilterTabs';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import { ActionButton, ListState } from '../../components/consultation/CaseParts';
import DoneSheet from '../../components/vaccination/DoneSheet';
import VaccinationCard from '../../components/vaccination/VaccinationCard';
import VaccinationForm from '../../components/vaccination/VaccinationForm';
import { consultationRequest, showError } from '../../utils/consultations';
import { isDone } from '../../utils/vaccinations';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VaccinationScreenStyles';

const SEASONS = [
  { period: 'Feb – Mar:', vaccines: 'FMD (1st Dose) & HS Pre-Monsoon' },
  { period: 'May – Jun:', vaccines: 'Black Quarter (BQ) & Anthrax' },
  { period: 'Sep – Oct:', vaccines: 'FMD (2nd Booster) & HS Post-Monsoon' }
];

/** Which vaccines are usual at which time of the year, folded in until it is tapped. */
function SeasonGuide() {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.guide}>
      <TouchableOpacity style={styles.guideHead} onPress={() => setOpen(!open)} accessibilityRole="button">
        <Feather name="info" size={18} color={colors.primary} />
        <Text style={styles.guideTitle}>{t('Seasonal Vaccination Guide')}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} />
      </TouchableOpacity>
      {open && SEASONS.map(({ period, vaccines }) => (
        <View key={period} style={styles.season}>
          <Text style={styles.period}>{t(period)}</Text>
          <Text style={styles.seasonText}>{t(vaccines)}</Text>
        </View>
      ))}
    </View>
  );
}

/** The farmer's vaccinations: those a vet advised and their own. */
export default function VaccinationScreen() {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const [tab, setTab] = useState('upcoming');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null); // The first values of the open form
  const [doneItem, setDoneItem] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems(await consultationRequest('/api/farmer/vaccinations'));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  const add = async (vaccination) => {
    try {
      await consultationRequest('/api/farmer/vaccinations', 'POST', vaccination);
      setTab(vaccination.nextDueDate ? 'upcoming' : 'done');
      void load();
      return true;
    } catch (err) {
      showError(err);
      return false;
    }
  };

  const remove = async (item) => {
    try {
      await consultationRequest(`/api/farmer/vaccinations/${item.id}`, 'DELETE');
      setItems((prev) => prev.filter(({ id }) => id !== item.id));
    } catch (err) {
      showError(err);
    }
  };

  const confirmRemove = (item) => Alert.alert(
    t('Remove vaccination?'),
    t('It will be removed from your list, and you will get no more reminders for it.'),
    [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Remove'), style: 'destructive', onPress: () => remove(item) }
    ]
  );

  const planNext = (item) => setForm({
    vaccine: item.vaccine_name,
    animal: { tag: item.animal_tag, type: item.animal_type }
  });

  const upcoming = items.filter((item) => !isDone(item));
  const done = items.filter(isDone);
  const isUpcoming = tab === 'upcoming';

  const renderItem = ({ item }) => (
    <VaccinationCard item={item} onRemove={() => confirmRemove(item)}>
      {isDone(item) ? (
        <ActionButton kind="secondary" icon="calendar" label={t('Plan next dose')} onPress={() => planNext(item)} style={styles.action} />
      ) : (
        <>
          <ActionButton icon="check" label={t('Mark as given')} onPress={() => setDoneItem(item)} style={styles.action} />
          <ActionButton
            kind="secondary"
            label={t('Buy')}
            icon="shopping-bag"
            onPress={() => navigation.navigate('Marketplace', { category: 'Vaccines' })}
          />
        </>
      )}
    </VaccinationCard>
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Vaccination')}
        right={<HeaderButton icon="plus" label={t('Add Vaccination')} onPress={() => setForm({})} />}
      />
      <FilterTabs
        tabs={[
          { id: 'upcoming', label: t('Upcoming'), count: upcoming.length },
          { id: 'done', label: t('Given'), count: done.length }
        ]}
        value={tab}
        onChange={setTab}
      />
      <FlatList
        data={isUpcoming ? upcoming : done}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshing={refreshing}
        onRefresh={refresh}
        ListHeaderComponent={<SeasonGuide />}
        ListEmptyComponent={(
          <ListState
            loading={loading}
            error={error}
            onRetry={refresh}
            icon="calendar"
            title={isUpcoming ? t('No upcoming vaccinations') : t('No vaccinations given yet')}
            text={isUpcoming
              ? t('Vaccinations advised by your doctor appear here. You can also add your own with the + button.')
              : t('A vaccination moves here when you mark it as given.')}
          />
        )}
      />
      <FarmerBottomNav assistant />
      <VaccinationForm
        visible={!!form}
        title={t('Add Vaccination')}
        submitLabel={t('Save vaccination')}
        animalsPath="/api/vaccinations/animals"
        start={form}
        onSubmit={add}
        onClose={() => setForm(null)}
      />
      <DoneSheet
        item={doneItem}
        onSaved={() => {
          setDoneItem(null);
          void load();
        }}
        onClose={() => setDoneItem(null)}
      />
    </View>
  );
}
