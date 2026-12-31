import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, ScrollView, Alert, Image, Modal } from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { deleteRecord } from '../../utils/recordsStore';
import { getProfile } from '../../utils/profileStore';
import { t, useTranslation } from '../../utils/translate';
import { scanTexts } from '../../utils/scanResult';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/HealthRecordsScreenStyles';
import { useSyncedRecords } from '../../hooks/useSyncedRecords';
import ScreenHeader from '../../components/common/ScreenHeader';
import HeaderButton from '../../components/common/HeaderButton';
import SearchBox from '../../components/common/SearchBox';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import StatsRow from '../../components/common/StatsRow';
import FilterTabs from '../../components/common/FilterTabs';
import Pill from '../../components/common/Pill';
import useStyles from '../../hooks/useStyles';
import { getToneStyles } from '../../styles/toneStyles';

const RISK_TONES = { 'High Risk': 'red', 'Medium Risk': 'amber', 'Low Risk': 'green' };
const STATUS_TONES = { pending_vet: 'amber', Active: 'red', 'Under Treatment': 'amber' };
const statusLabel = (status) => (status === 'pending_vet' ? 'Pending Doctor Approval' : status);

/** What the AI wrote about a saved scan. Older scans have only the description and first aid. */
function ScanTexts({ record }) {
  const styles = useStyles(getStyles);
  const { isUrdu } = useTranslation();
  const { signs, description, firstAid, avoid, spread } = scanTexts(record, isUrdu);
  const sections = [
    { title: 'What the AI saw', items: signs },
    { title: 'Description', text: description },
    { title: 'First aid before the vet comes', items: firstAid },
    { title: 'What not to do', items: avoid },
    { title: 'Can it spread?', text: spread }
  ];
  return sections.filter(({ items, text }) => items?.length || text).map(({ title, items, text }) => (
    <View key={title}>
      <Text style={styles.sectionTitleModal}>{t(title)}</Text>
      {!!text && <Text style={styles.detailTextModal}>{text}</Text>}
      {items?.map((item) => (
        <View key={item} style={styles.bulletRowModal}>
          <Text style={[styles.bulletDotModal, isUrdu && styles.bulletRowModalText]}>•</Text>
          <Text style={styles.bulletTextModal}>{item}</Text>
        </View>
      ))}
    </View>
  ));
}

export default function HealthRecordsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const tones = useStyles(getToneStyles);
  const params = route.params || {};
  const [activeUserName, setActiveUserName] = useState(params.userName || getProfile().userName);
  const userName = activeUserName;
  const userId = params.userId || null;

  const { isUrdu } = useTranslation();

  
  const [records, setRecords] = useSyncedRecords((profile) => setActiveUserName(profile.userName));
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All'); 
  const [showFilterOptions, setShowFilterOptions] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const handleOpenRecordDetail = (record) => {
    setSelectedRecord(record);
    setDetailModalVisible(true);
  };

  const handleDeleteRecord = (rec) => {
    if (!rec) return;
    Alert.alert(
      t('Delete Health Record'),
      t('Are you sure you want to delete this animal health record? This action cannot be undone.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              const recId = rec.id;
              await deleteRecord(recId);
              setRecords(prev => prev.filter(r => r.id !== recId));
              if (selectedRecord?.id === recId) {
                setDetailModalVisible(false);
                setSelectedRecord(null);
              }
              Alert.alert(t('Success'), t('Health record deleted successfully.'));
            } catch (err) {
              console.error('Error deleting record:', err);
              Alert.alert(t('Error'), 'Failed to delete record.');
            }
          }
        }
      ]
    );
  };

  
  useEffect(() => {
    setActiveUserName(getProfile().userName);
  }, []);

  
  const filteredRecords = records.filter((rec) => {
    
    const searchLower = (searchQuery || '').toLowerCase();
    const matchesSearch = 
      (rec.animalId || '').toLowerCase().includes(searchLower) ||
      (rec.disease || '').toLowerCase().includes(searchLower) ||
      (rec.diseaseUrdu ? rec.diseaseUrdu.includes(searchQuery) : false);

    
    let matchesFilter = true;
    if (activeFilter !== 'All') {
      if (activeFilter === 'Active') {
        matchesFilter = rec.status === 'Active';
      } else if (activeFilter === 'Under Treatment') {
        matchesFilter = rec.status === 'Under Treatment';
      } else if (activeFilter === 'Recovered') {
        matchesFilter = rec.status === 'Recovered';
      } else if (activeFilter === 'Healthy') {
        matchesFilter = rec.status === 'Healthy';
      }
    }

    return matchesSearch && matchesFilter;
  });

  
  const totalScans = records.length;
  const activeCases = records.filter(r => r.status === 'Active' || r.status === 'Under Treatment').length;
  const healthyCount = records.filter(r => r.status === 'Healthy' || r.status === 'Recovered').length;

  const getIconComponent = (iconName, color) => {
    if (iconName === 'alert-circle') {
      return <Feather name="alert-circle" size={22} color={color} />;
    } else if (iconName === 'check-circle') {
      return <Feather name="check-circle" size={22} color={color} />;
    } else {
      return <Feather name="trending-up" size={22} color={color} />;
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Health Records')}
        back={false}
        right={<HeaderButton icon="sliders" label={t('Filter')} onPress={() => setShowFilterOptions(!showFilterOptions)} />}
      >
        <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder={t('Search records...')} />
      </ScreenHeader>

      {showFilterOptions && (
        <FilterTabs
          tabs={['All', 'Active', 'Under Treatment', 'Recovered', 'Healthy'].map((id) => ({ id, label: t(id) }))}
          value={activeFilter}
          onChange={setActiveFilter}
        />
      )}

      <ScrollView
        style={styles.safeAreaScroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.statsCard}>
          <StatsRow
            items={[
              { label: t('Total Scans'), value: totalScans },
              { label: t('Active Cases'), value: activeCases },
              { label: t('Healthy'), value: healthyCount },
            ]}
          />
        </View>

        <View style={styles.recordsListContainer}>
          {filteredRecords.length > 0 ? (
            filteredRecords.map((rec) => (
              <TouchableOpacity key={rec.id} style={styles.recordCard} onPress={() => handleOpenRecordDetail(rec)}>
                <View style={[styles.iconContainer, styles.recordCardBox]}>
                  {rec.uri ? (
                    <Image source={{ uri: rec.uri }} style={styles.iconContainerImage} />
                  ) : (
                    getIconComponent(rec.icon, rec.color)
                  )}
                </View>

                <View style={styles.detailsContainer}>
                  <Text style={styles.diseaseTitle}>{scanTexts(rec, isUrdu).name}</Text>
                  <Text style={styles.animalSub}>
                    {rec.animalId} • {rec.timeAgo || rec.date}
                  </Text>
                  
                  <View style={styles.badgesRow}>
                    <Pill label={t(rec.risk)} tone={RISK_TONES[rec.risk] || 'green'} />
                    <Pill label={t(statusLabel(rec.status))} tone={STATUS_TONES[rec.status] || 'green'} />
                  </View>
                  {rec.needsVetReview && (
                    <Text style={styles.needsConfirmationByText}>
                      {t('Needs confirmation by a vet')}
                    </Text>
                  )}
                </View>

                <View style={styles.rightContainer}>
                  <Text style={styles.confidenceText}>{rec.confidence}</Text>
                  <TouchableOpacity
                    style={styles.rightContainerButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    onPress={() => handleDeleteRecord(rec)}
                  >
                    <Feather name="trash-2" size={16} color={colors.accentRed} />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.emptyContainer}>
              <Feather name="info" size={32} color={colors.textMuted} style={styles.emptyContainerIcon} />
              <Text style={styles.emptyText}>{t('No records found matching criteria')}</Text>
            </View>
          )}
        </View>

        
        <View style={styles.safeAreaBox} />
      </ScrollView>

      
      <Modal
        animationType="slide"
        transparent={true}
        statusBarTranslucent
        visible={detailModalVisible}
        onRequestClose={() => setDetailModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={[styles.modalContainer, styles.modalBgBox]}>
            {selectedRecord && (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{t('Animal Record')} ({selectedRecord.animalId})</Text>
                  <TouchableOpacity onPress={() => setDetailModalVisible(false)}>
                    <Feather name="x" size={24} color={colors.textPrimary} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} style={styles.modalContainerScroll}>
                  
                  {selectedRecord.uri && (
                    <View style={styles.detailImageWrapper}>
                      <Image source={{ uri: selectedRecord.uri }} style={styles.detailImage} />
                    </View>
                  )}

                  
                  <View style={styles.detailHeaderInfo}>
                    <View style={styles.detailHeaderInfoBox}>
                      <Text style={styles.detailDisease}>{scanTexts(selectedRecord, isUrdu).name}</Text>
                    </View>
                    <Pill label={t(statusLabel(selectedRecord.status))} tone={STATUS_TONES[selectedRecord.status] || 'green'} />
                  </View>

                  
                  <View style={styles.detailTable}>
                    <View style={styles.tableRow}>
                      <Text style={styles.tableLabel}>{t('Animal Type:')}</Text>
                      <Text style={styles.tableVal}>{t(selectedRecord.animalType)}</Text>
                    </View>
                    {!!selectedRecord.breed && (
                      <View style={styles.tableRow}>
                        <Text style={styles.tableLabel}>{t('Likely breed')}:</Text>
                        <Text style={styles.tableVal}>{selectedRecord.breed}</Text>
                      </View>
                    )}
                    {!!scanTexts(selectedRecord, isUrdu).breedKind && (
                      <View style={styles.tableRow}>
                        <Text style={styles.tableLabel}>{t('Breed origin')}:</Text>
                        <Text style={styles.tableVal}>{scanTexts(selectedRecord, isUrdu).breedKind}</Text>
                      </View>
                    )}
                    <View style={styles.tableRow}>
                      <Text style={styles.tableLabel}>{t('Date & Time:')}</Text>
                      <Text style={styles.tableVal}>{selectedRecord.date}</Text>
                    </View>
                    <View style={styles.tableRow}>
                      <Text style={styles.tableLabel}>{t('Confidence:')}</Text>
                      <Text style={styles.tableVal}>{selectedRecord.confidence}</Text>
                    </View>
                    <View style={styles.tableRow}>
                      <Text style={styles.tableLabel}>{t('Risk Level:')}</Text>
                      <Text style={[styles.tableVal, tones.text[RISK_TONES[selectedRecord.risk] || 'green']]}>
                        {t(selectedRecord.risk)}
                      </Text>
                    </View>
                  </View>

                  
                  <ScanTexts record={selectedRecord} />
                </ScrollView>

                
                <View style={styles.modalContainerRow}>
                  <TouchableOpacity 
                    style={[styles.consultVetBtnModal, styles.detailHeaderInfoBox]} 
                    onPress={() => {
                      setDetailModalVisible(false);
                      const fullRecord = {
                        ...selectedRecord,
                        animalId: selectedRecord?.animalId || selectedRecord?.id,
                        imageUrl: selectedRecord?.imageUrl || selectedRecord?.uri,
                        disease: selectedRecord?.disease,
                        confidence: selectedRecord?.confidence,
                        animalType: selectedRecord?.animalType,
                        breed: selectedRecord?.breed,
                        description: selectedRecord?.description,
                        firstAid: selectedRecord?.firstAid,
                        descriptionUrdu: selectedRecord?.descriptionUrdu,
                        firstAidUrdu: selectedRecord?.firstAidUrdu
                      };
                      navigation.navigate('VeterinariansList', { userName, userId, initialRecord: fullRecord });
                    }}
                  >
                    <Feather name="message-circle" size={18} color="#FFF" style={styles.searchContainerIcon} />
                    <Text style={styles.consultVetBtnTextModal}>{t('Consult Veterinarian')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.modalContainerButton}
                    onPress={() => handleDeleteRecord(selectedRecord)}
                  >
                    <Feather name="trash-2" size={20} color={colors.accentRed} />
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <FarmerBottomNav active="HealthRecords" params={{ userName, userId }} assistant />
    </View>
  );
}
