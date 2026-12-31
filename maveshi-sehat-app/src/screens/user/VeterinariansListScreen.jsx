import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import ScreenHeader from '../../components/common/ScreenHeader';
import { ActionButton, Avatar, ListState } from '../../components/consultation/CaseParts';
import { ScanRow } from '../../components/consultation/CaseInfo';
import RequestSheet from '../../components/consultation/RequestSheet';
import { consultationRequest, doctorName } from '../../utils/consultations';
import { getProfile } from '../../utils/profileStore';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VeterinariansListScreenStyles';
import SearchBox from '../../components/common/SearchBox';

function DoctorCard({ vet, onRequest }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const details = [
    vet.district,
    vet.experience_years ? `${vet.experience_years} ${t('years experience')}` : ''
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Avatar name={vet.full_name} large />
        <View style={styles.info}>
          <Text style={[styles.name, styles.mainText]} numberOfLines={1}>{doctorName(vet.full_name)}</Text>
          <Text style={[styles.detail, styles.mutedText]} numberOfLines={1}>
            {vet.specialization || t('Veterinarian')}
          </Text>
          {!!details && <Text style={[styles.detail, styles.mutedText]} numberOfLines={1}>{details}</Text>}
        </View>
        {vet.rating > 0 && (
          <View style={styles.rating}>
            <Feather name="star" size={14} color={colors.accentAmber} />
            <Text style={[styles.ratingText, styles.mainText]}>{vet.rating.toFixed(1)}</Text>
            <Text style={[styles.detail, styles.mutedText]}> ({vet.total_reviews})</Text>
          </View>
        )}
      </View>
      <ActionButton label={t('Request consultation')} onPress={onRequest} style={styles.button} />
    </View>
  );
}

/** Verified doctors, those in the farmer's district first, and the form to ask one for a consultation. */
export default function VeterinariansListScreen() {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const { initialRecord } = useRoute().params || {};
  const { colors } = useTheme();
  const [vets, setVets] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedVet, setSelectedVet] = useState(null);

  const load = useCallback(async () => {
    const { location, district } = getProfile();
    const area = String(location || district || '').trim();
    try {
      setVets(await consultationRequest(`/api/vets${area ? `?district=${encodeURIComponent(area)}` : ''}`));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  const requestSent = () => {
    setSelectedVet(null);
    navigation.navigate('MyConsultations');
    Alert.alert(t('Request Sent'), t('We will notify you as soon as the doctor answers.'));
  };

  const words = search.trim().toLowerCase();
  const shown = vets.filter((vet) => `${vet.full_name} ${vet.specialization || ''}`.toLowerCase().includes(words));

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Veterinarians')}>
        <SearchBox value={search} onChange={setSearch} placeholder={t('Search by name or specialization')} />
      </ScreenHeader>
      <FlatList
        data={shown}
        keyExtractor={(vet) => String(vet.id)}
        renderItem={({ item }) => <DoctorCard vet={item} onRequest={() => setSelectedVet(item)} />}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshing={refreshing}
        onRefresh={refresh}
        ListHeaderComponent={(
          <>
            {initialRecord && (
              <>
                <Text style={[styles.note, styles.mutedText]}>{t('This report will be sent to the doctor you choose:')}</Text>
                <ScanRow record={initialRecord} style={styles.scan} />
              </>
            )}
          </>
        )}
        ListEmptyComponent={(
          <ListState
            loading={loading}
            error={error}
            onRetry={refresh}
            icon="users"
            title={words ? t('Nothing found') : t('No veterinarians available right now')}
          />
        )}
      />
      <RequestSheet vet={selectedVet} record={initialRecord} onClose={() => setSelectedVet(null)} onSent={requestSent} />
    </View>
  );
}
