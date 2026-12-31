import React, { useState, useEffect, useMemo } from 'react';
import { View, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import DirectionIcon from '../../components/common/DirectionIcon';
import { useRoute } from '@react-navigation/native';
import { getProfile, subscribeProfile } from '../../utils/profileStore';
import { t } from '../../utils/translate';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/VetPrescriptionsScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import ScreenHeader from '../../components/common/ScreenHeader';
import FilterTabs from '../../components/common/FilterTabs';
import SearchBox from '../../components/common/SearchBox';

export default function VetPrescriptionsScreen() {
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const route = useRoute();
  const params = route.params || {};

  const [activeTab, setActiveTab] = useState('History');
  const [searchQuery, setSearchQuery] = useState('');

  const [, forceUpdate] = useState(0);
  useEffect(() => {
    const unsubscribe = subscribeProfile(() => forceUpdate(n => n + 1));
    return () => unsubscribe();
  }, []);


  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const baseUrl = 'https://maveshi-sehat-api.onrender.com';

  const fetchPrescriptions = async () => {
    try {
      const profile = getProfile();
      const response = await apiFetch(`${baseUrl}/api/vet/prescriptions?vetName=${encodeURIComponent(profile?.fullName || '')}`);
      const data = await response.json();
      if (response.ok) {
        setPrescriptions(data);
      }
    } catch (err) {
      console.error('Error fetching prescriptions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchPrescriptions();
  }, []);

  const handleDeletePrescription = (item) => {
    Alert.alert(
      t('Delete Prescription'),
      t('Are you sure you want to delete this prescription record? This action cannot be undone.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await apiFetch(`${baseUrl}/api/vet/prescriptions/${item.id}`, {
                method: 'DELETE',
              });
              if (res.ok) {
                setPrescriptions(prev => prev.filter(p => p.id !== item.id));
                Alert.alert(t('Success'), t('Prescription deleted successfully.'));
              } else {
                Alert.alert(t('Error'), 'Failed to delete prescription.');
              }
            } catch (err) {
              console.error('Delete prescription error:', err);
              Alert.alert(t('Error'), 'Network error deleting prescription.');
            }
          }
        }
      ]
    );
  };


  const [patientInfo, setPatientInfo] = useState({ ownerName: '', animal: '' });
  const [farmers, setFarmers] = useState([]);
  const [selectedFarmer, setSelectedFarmer] = useState(null);
  const [searchingFarmers, setSearchingFarmers] = useState(false);
  const [farmerSearchError, setFarmerSearchError] = useState('');
  const [diagnosisEng, setDiagnosisEng] = useState('');
  const [diagnosisUrdu, setDiagnosisUrdu] = useState('');
  const [medicines, setMedicines] = useState([{ name: '', dose: '', frequency: '', days: '' }]);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const fetchFarmers = async () => {
      const profile = getProfile();
      const vetId = profile?.userId || params.userId;
      const query = patientInfo.ownerName.trim();
      if (!vetId || query.length < 2 || selectedFarmer) {
        setFarmers([]);
        setFarmerSearchError('');
        return;
      }

      setSearchingFarmers(true);
      try {
        const response = await apiFetch(
          `${baseUrl}/api/vet/farmers?vetId=${encodeURIComponent(vetId)}&search=${encodeURIComponent(query)}`
        );
        const responseText = await response.text();
        let data;
        try {
          data = responseText ? JSON.parse(responseText) : {};
        } catch {
          throw new Error('Server returned an unexpected response. Please try again.');
        }
        if (!response.ok) throw new Error(data.error || 'Failed to fetch farmers');
        setFarmers(Array.isArray(data) ? data : (data.farmers || []));
        setFarmerSearchError('');
      } catch (err) {
        console.error('Error fetching farmers:', err);
        setFarmers([]);
        setFarmerSearchError(err.message || 'Unable to search farmers.');
      } finally {
        setSearchingFarmers(false);
      }
    };

    if (activeTab !== 'Write New') return undefined;
    const timer = setTimeout(fetchFarmers, 300);
    return () => clearTimeout(timer);
  }, [activeTab, patientInfo.ownerName, selectedFarmer]);

  const farmerSuggestions = useMemo(() => {
    const query = patientInfo.ownerName.trim().toLowerCase();
    if (!query || selectedFarmer) return [];
    return farmers
      .filter(farmer => (farmer.full_name || '').toLowerCase().includes(query))
      .slice(0, 6);
  }, [farmers, patientInfo.ownerName, selectedFarmer]);

  const handleAddMedicine = () => {
    setMedicines([...medicines, { name: '', dose: '', frequency: '', days: '' }]);
  };

  const handleMedicineChange = (index, field, value) => {
    const updated = [...medicines];
    updated[index][field] = value;
    setMedicines(updated);
  };

  const handleSendPrescription = async () => {
    if (!selectedFarmer || !diagnosisEng.trim()) {
      Alert.alert(t('Missing Info') || 'Missing Info', 'Select a farmer from the suggestions and enter a diagnosis.');
      return;
    }

    const validMedicines = medicines.filter(m => m.name.trim() !== '');
    if (validMedicines.length === 0) {
      Alert.alert(t('Missing Info') || 'Missing Info', t('Please add at least one medicine.') || 'Please add at least one medicine.');
      return;
    }

    setSending(true);
    try {
      const profile = getProfile();
      const response = await apiFetch(`${baseUrl}/api/vet/prescriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vetId: profile?.userId || params.userId,
          vetName: profile?.fullName || params.userName,
          farmerId: selectedFarmer.id,
          farmerName: patientInfo.ownerName.trim(),
          animal: patientInfo.animal.trim(),
          diagnosis: diagnosisEng.trim(),
          diagnosisUrdu: diagnosisUrdu.trim(),
          medicines: validMedicines,
          notes: notes.trim()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        Alert.alert(t('Error'), t(data.error || 'Failed to send prescription.'));
        return;
      }

      Alert.alert(
        t('Success') || 'Success',
        t('Prescription sent successfully!') || 'Prescription sent successfully!',
        [{ text: t('OK') || 'OK' }]
      );

      // Reset form
      setPatientInfo({ ownerName: '', animal: '' });
      setSelectedFarmer(null);
      setDiagnosisEng('');
      setDiagnosisUrdu('');
      setMedicines([{ name: '', dose: '', frequency: '', days: '' }]);
      setNotes('');
      setActiveTab('History');

      // Refresh prescriptions list
      setLoading(true);
      void fetchPrescriptions();
    } catch (err) {
      console.error('Error sending prescription:', err);
      Alert.alert(t('Error') || 'Error', t('Network error. Please try again.') || 'Network error. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const filteredPrescriptions = useMemo(() => {
    if (!searchQuery.trim()) return prescriptions;
    const q = searchQuery.toLowerCase();
    return prescriptions.filter(p => {
      const owner = (p.farmer_name || '').toLowerCase();
      const diag = (p.prescription_data?.diagnosis || '').toLowerCase();
      const id = (p.id || '').toString().toLowerCase();
      return owner.includes(q) || diag.includes(q) || id.includes(q);
    });
  }, [prescriptions, searchQuery]);

  const renderHistory = () => (
    <View style={[styles.historyContainer, styles.historyList]}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.historyContainerBox} />
      ) : filteredPrescriptions.length > 0 ? (
        filteredPrescriptions.map((item, index) => renderPrescriptionCard(item, index))
      ) : (
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="file-document-outline" size={60} color={colors.textMuted} />
          <Text style={styles.emptyText}>{t('No prescriptions found.')}</Text>
        </View>
      )}
    </ScrollView>
  </View>
  );

  const renderPrescriptionCard = (item, index) => {
    let data = item.prescription_data;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch (e) {
        data = null;
      }
    }
    if (!data) return null;
    return (
      <View key={index} style={styles.historyCard}>
        <View style={styles.historyCardHeader}>
          <Text style={styles.historyFarmerName}>{item.farmer_name || t('Farmer')}</Text>
          <View style={styles.searchByOwnerRow}>
            <Text style={styles.historyDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
            <TouchableOpacity
              onPress={() => handleDeletePrescription(item)}
              style={styles.historyCardHeaderButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Feather name="trash-2" size={15} color={colors.accentRed} />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.historyDiagnosis}>{t('Diagnosis')}: {data.diagnosis || t('General Treatment')}</Text>
        <View style={styles.historyDivider} />
        {data.medicines && Array.isArray(data.medicines) && data.medicines.map((m, i) => (
          <Text key={i} style={styles.historyMedicineText}>• {m.name || 'Medicine'} - {m.dosage || ''} ({m.duration || ''})</Text>
        ))}
      </View>
    );
  };

  const renderWriteNew = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      style={styles.writeNewScroll}
      contentContainerStyle={styles.writeNewContainer}
    >
      <View style={styles.formSection}>
        <View style={styles.sectionTitleRow}>
          <Feather name="user" size={16} color={colors.textMuted} />
          <Text style={styles.sectionTitleText}>{t('PATIENT INFO')}</Text>
        </View>

        <Text style={styles.inputLabel}>{t('Owner Name')}</Text>
        <View style={styles.autocompleteContainer}>
          <View style={styles.autocompleteInputRow}>
            <Feather name="user" size={17} color={selectedFarmer ? colors.primary : colors.textSecondary} />
            <TextInput
              style={styles.autocompleteInput}
              placeholder={t('Search registered farmer...')}
              placeholderTextColor={colors.inputPlaceholder}
              value={patientInfo.ownerName}
              onChangeText={val => {
                setSelectedFarmer(null);
                setPatientInfo({ ...patientInfo, ownerName: val });
              }}
            />
            {selectedFarmer && <Feather name="check-circle" size={18} color={colors.primary} />}
          </View>
          {farmerSuggestions.length > 0 && (
            <View style={styles.suggestionsList}>
              {farmerSuggestions.map(farmer => (
                <TouchableOpacity
                  key={farmer.id}
                  style={styles.suggestionItem}
                  onPress={() => {
                    setSelectedFarmer(farmer);
                    setPatientInfo({ ...patientInfo, ownerName: farmer.full_name });
                  }}
                >
                  <View style={styles.suggestionAvatar}>
                    <Text style={styles.suggestionAvatarText}>{farmer.full_name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={styles.suggestionDetails}>
                    <Text style={styles.suggestionName}>{farmer.full_name}</Text>
                    {!!farmer.district && <Text style={styles.suggestionMeta}>{farmer.district}</Text>}
                  </View>
                  <DirectionIcon name="chevron-right" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
        {searchingFarmers && <Text style={styles.helperText}>{t('Searching your contacted farmers...')}</Text>}
        {!searchingFarmers && farmerSearchError ? (
          <Text style={styles.errorText}>{t(farmerSearchError)}</Text>
        ) : null}
        {!searchingFarmers && !farmerSearchError && patientInfo.ownerName.trim().length >= 2 && !selectedFarmer && farmerSuggestions.length === 0 && (
          <Text style={styles.helperText}>{t('No contacted farmer found with this name.')}</Text>
        )}

        <Text style={styles.inputLabel}>{t('Animal')}</Text>
        <TextInput
          style={styles.inputField}
          placeholder={t('e.g. Cow, 4 years old')}
          value={patientInfo.animal}
          onChangeText={val => setPatientInfo({ ...patientInfo, animal: val })}
        />
      </View>

      <View style={styles.formSection}>
        <View style={styles.sectionTitleRow}>
          <Feather name="file-text" size={16} color={colors.textMuted} />
          <Text style={styles.sectionTitleText}>{t('DIAGNOSIS')}</Text>
        </View>

        <Text style={styles.inputLabel}>{t('Diagnosis (English)')}</Text>
        <TextInput
          style={styles.inputField}
          placeholder={t('e.g. Lumpy Skin Disease')}
          value={diagnosisEng}
          onChangeText={setDiagnosisEng}
        />

        <Text style={styles.inputLabel}>{t('Diagnosis (Urdu)')}</Text>
        <TextInput
          style={styles.inputField}
          placeholder={t('Enter Urdu diagnosis (optional)')}
          textAlign="right"
          value={diagnosisUrdu}
          onChangeText={setDiagnosisUrdu}
        />
      </View>

      <View style={styles.formSection}>
        <View style={styles.sectionTitleRow}>
          <View style={styles.searchByOwnerRow}>
            <Feather name="paperclip" size={16} color={colors.textMuted} />
            <Text style={styles.sectionTitleText}>{t('MEDICINES')}</Text>
          </View>
          <TouchableOpacity onPress={handleAddMedicine}>
            <Text style={styles.addMedicineBtn}>+ {t('Add')}</Text>
          </TouchableOpacity>
        </View>

        {medicines.map((med, index) => (
          <View key={index} style={styles.medicineCard}>
            <Text style={styles.medicineIndex}>{t('Medicine')} {index + 1}</Text>
            <TextInput
              style={styles.inputField}
              placeholder={t('Medicine name')}
              value={med.name}
              onChangeText={val => handleMedicineChange(index, 'name', val)}
            />
            <View style={styles.medicineDetailsRow}>
              <TextInput
                style={[styles.inputField, styles.halfInput]}
                placeholder={t('Dose')}
                value={med.dose}
                onChangeText={val => handleMedicineChange(index, 'dose', val)}
              />
              <TextInput
                style={[styles.inputField, styles.halfInput]}
                placeholder={t('Frequency')}
                value={med.frequency}
                onChangeText={val => handleMedicineChange(index, 'frequency', val)}
              />
              <TextInput
                style={[styles.inputField, styles.halfInput]}
                placeholder={t('Days')}
                value={med.days}
                onChangeText={val => handleMedicineChange(index, 'days', val)}
                keyboardType="numeric"
              />
            </View>
          </View>
        ))}
      </View>

      <View style={styles.formSection}>
        <Text style={styles.sectionTitleText}>{t('NOTES')}</Text>
        <TextInput
          style={[styles.inputField, styles.textArea]}
          placeholder={t('Additional instructions for the owner...')}
          multiline
          numberOfLines={4}
          value={notes}
          onChangeText={setNotes}
        />
      </View>

      <TouchableOpacity
        style={[styles.sendBtn, sending && styles.sendPrescriptionButton]}
        onPress={handleSendPrescription}
        disabled={sending}
        activeOpacity={0.8}
      >
        {sending ? (
          <ActivityIndicator size="small" color="#FFF" />
        ) : (
          <Text style={styles.sendBtnText}>{t('Send Prescription')}</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Prescriptions')}>
        {activeTab === 'History' && (
          <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder={t('Search by owner, diagnosis, ID...')} />
        )}
      </ScreenHeader>

      <FilterTabs
        tabs={['History', 'Write New'].map((id) => ({ id, label: t(id) }))}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === 'History' ? renderHistory() : renderWriteNew()}

    </View>
  );
}
