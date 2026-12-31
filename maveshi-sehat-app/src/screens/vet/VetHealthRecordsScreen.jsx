import React, { useState, useEffect } from 'react';
import { View, FlatList, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { t } from '../../utils/translate';
import { scanRisk } from '../../utils/scanResult';
import { subscribeProfile, getProfile } from '../../utils/profileStore';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/VetHealthRecordsScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import { printTableReport } from '../../utils/printReport';
import ScreenHeader from '../../components/common/ScreenHeader';
import HeaderButton from '../../components/common/HeaderButton';
import SearchBox from '../../components/common/SearchBox';
import FilterTabs from '../../components/common/FilterTabs';
import Pill from '../../components/common/Pill';
import useStyles from '../../hooks/useStyles';
import { getToneStyles, percentWidth } from '../../styles/toneStyles';

export default function VetHealthRecordsScreen() {
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const tones = useStyles(getToneStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};
  const profile = getProfile();
  const userId = params.user?.id || params.userId || profile?.userId || null;

  const [, forceUpdate] = useState(0);
  useEffect(() => {
    const unsubscribe = subscribeProfile(() => forceUpdate(n => n + 1));
    return () => unsubscribe();
  }, []);

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('All'); 
  const [searchQuery, setSearchQuery] = useState('');

  const fetchRecords = async () => {
    try {
      if (!userId) {
        setRecords([]);
        setLoading(false);
        return;
      }
      const baseUrl = 'https://maveshi-sehat-api.onrender.com';
      const url = `${baseUrl}/api/consultations/vet/${userId}`;
      const response = await apiFetch(url);
      if (!response.ok) throw new Error('Failed to fetch records');
      const data = await response.json();
      
      const aiRecords = (data.consultations || []).filter(c => c.ai_record_data !== null);
      setRecords(aiRecords);
    } catch (error) {
      console.error('Error fetching records:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRecords();
  }, [userId]);

  const handleDownloadRecords = async () => {
    if (filteredRecords.length === 0) {
      Alert.alert(t('Export Records'), t('There are no records to export.'));
      return;
    }
    try {
      await printTableReport({
        title: t('Health Records'),
        subtitle: `${profile?.fullName || profile?.userName || ''} - ${new Date().toLocaleDateString()}`,
        columns: [t('Date'), t('Farmer'), t('District'), t('Diagnosis'), t('Confidence')],
        rows: filteredRecords.map((item) => {
          const aiData = safeParseAiData(item.ai_record_data);
          return [
            new Date(item.created_at).toLocaleDateString(),
            item.farmer_name || '-',
            item.farmer_district || '-',
            t(aiData?.disease || 'Livestock Scan'),
            aiData?.confidence ? `${Number.parseInt(aiData.confidence)}%` : '-'
          ];
        }),
        isUrdu: profile?.language === 'Urdu'
      });
    } catch (err) {
      console.warn('Export error:', err.message);
      Alert.alert(t('Export Records'), t('Could not export the records. Please try again.'));
    }
  };

  const tabs = ['All', 'LSD', 'FMD', 'Tick', 'BCS', 'Heat'];

  const safeParseAiData = (data) => {
    if (!data) return null;
    if (typeof data === 'object') return data;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  };

  const filteredRecords = records.filter(item => {
    const aiData = safeParseAiData(item.ai_record_data);
    const disease = (aiData?.disease || '').toLowerCase();
    const farmerName = (item.farmer_name || '').toLowerCase();
    const query = searchQuery.toLowerCase();

    const matchesSearch = disease.includes(query) || farmerName.includes(query);

    if (activeTab === 'All') return matchesSearch;
    if (activeTab === 'LSD') return matchesSearch && (disease.includes('lumpy') || disease.includes('lsd'));
    if (activeTab === 'FMD') return matchesSearch && (disease.includes('foot') || disease.includes('fmd') || disease.includes('mouth'));
    if (activeTab === 'Tick') return matchesSearch && (disease.includes('tick') || disease.includes('fever'));
    if (activeTab === 'BCS') return matchesSearch && (disease.includes('bcs') || disease.includes('body condition'));
    if (activeTab === 'Heat') return matchesSearch && (disease.includes('heat') || disease.includes('estrus'));

    return matchesSearch;
  });

  const renderRecordCard = ({ item }) => {
    const timeText = new Date(item.created_at).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric'
    });

    const aiData = safeParseAiData(item.ai_record_data);
    const diseaseName = aiData?.disease || 'Livestock Scan';
    const confidence = aiData?.confidence ? Number.parseInt(aiData.confidence) : null;

    const risk = scanRisk(aiData || {});
    const tone = risk?.tone || 'grey';

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.iconBox}>
            <MaterialCommunityIcons name="cow" size={24} color={colors.primary} />
          </View>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderBox}>
              <Text style={styles.diseaseName}>{diseaseName}</Text>
              <Text style={styles.dateText}>{timeText}</Text>
            </View>
            {risk && <Pill label={t(risk.label)} tone={tone} />}
          </View>
        </View>

        <View style={styles.infoRow}>
          <Feather name="user" size={14} color={colors.textSecondary} style={styles.infoIcon} />
          <Text style={styles.infoText}>{item.farmer_name || 'Farmer'}</Text>
          <View style={styles.dotSeparator} />
          <Feather name="map-pin" size={14} color={colors.textSecondary} style={styles.infoIcon} />
          <Text style={styles.infoText}>{item.farmer_district || '-'}</Text>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.modelTag}>
            <MaterialCommunityIcons name="brain" size={12} color={colors.primary} style={styles.infoIcon} />
            <Text style={styles.modelTagText}>{t('AI Scan')}</Text>
          </View>
        </View>

        <View style={styles.confidenceSection}>
          <View style={styles.confidenceHeader}>
            <Text style={styles.confidenceLabel}>{t('Confidence')}</Text>
            <Text style={[styles.confidenceValue, tones.text[tone]]}>{confidence === null ? '-' : `${confidence}%`}</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, tones.bar[tone], percentWidth(confidence)]} />
          </View>
        </View>

        <TouchableOpacity 
          style={styles.cardFooter}
          onPress={() => navigation.navigate('VetConsultations', { userName: params.userName, userId })}
          activeOpacity={0.7}
        >
          <Text style={styles.viewFullText}>{t('View Consultation')}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Health Records')}
        right={<HeaderButton icon="download" label={t('Download')} onPress={handleDownloadRecords} />}
      >
        <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder={t('Search owner or disease...')} />
      </ScreenHeader>

      <FilterTabs tabs={tabs.map((id) => ({ id, label: t(id) }))} value={activeTab} onChange={setActiveTab} />

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.safeAreaBox} />
      ) : (
        <FlatList
          style={styles.noAiHealthScroll}
          data={filteredRecords}
          renderItem={renderRecordCard}
          keyExtractor={(item, index) => item.id ? item.id.toString() : index.toString()}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="heart-pulse" size={60} color={colors.textMuted} />
              <Text style={styles.emptyText}>{t('No AI health records found.')}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}
