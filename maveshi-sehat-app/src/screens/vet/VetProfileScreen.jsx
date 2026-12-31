import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, ScrollView, Modal, Alert } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile, updateProfile, setUserLanguage, subscribeProfile } from '../../utils/profileStore';
import { ENGLISH_NAME_ERROR, isEnglishName } from '../../utils/personName';
import { logout } from '../../utils/logout';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/VetProfileScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import { openSupportEmail, openSupportPhone, openSupportWhatsApp } from '../../utils/support';
import { FaqList, InfoSections, InfoSheet } from '../../components/common/InfoModalParts';
import VetBottomNav from '../../components/common/VetBottomNav';
import ScreenHeader from '../../components/common/ScreenHeader';
import ProfileCard from '../../components/common/ProfileCard';
import OtherSideRow from '../../components/account/OtherSideRow';
import SettingsRow from '../../components/common/SettingsRow';
import SettingsSwitch from '../../components/common/SettingsSwitch';
import NotificationsRow from '../../components/common/NotificationsRow';
import KeyboardPadding from '../../components/common/KeyboardPadding';

export default function VetProfileScreen() {
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};

  const [profile, setProfile] = useState(getProfile());
  const [langModalVisible, setLangModalVisible] = useState(false);
  const [helpCenterModalVisible, setHelpCenterModalVisible] = useState(false);
  const [contactAdminModalVisible, setContactAdminModalVisible] = useState(false);
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeProfile((updatedProfile) => {
      setProfile(updatedProfile);
    });
    return () => unsubscribe();
  }, []);

  // Modals state
  const [activeModal, setActiveModal] = useState(null); // 'editProfile' | 'license' | 'specialization' | 'availability' | null

  const [stats, setStats] = useState({ cases: 0, prescriptions: 0, rating: '-' });
  const [loadingStats, setLoadingStats] = useState(true);

  // Form states initialized dynamically from profile
  const [formName, setFormName] = useState(profile.userName || profile.fullName || '');
  const [formLicense, setFormLicense] = useState(profile.license || profile.pvmcNumber || '');
  const [formSpec, setFormSpec] = useState(profile.specialization || '');
  const [formAvail, setFormAvail] = useState(profile.availability || profile.availabilitySchedule || '');
  const [consultationMode, setConsultationMode] = useState(profile.consultationMode || 'Chat + Video');
  const [consultModeModalVisible, setConsultModeModalVisible] = useState(false);

  const baseUrl = 'https://maveshi-sehat-api.onrender.com';
  const vetId = profile.userId || params.userId;

  useEffect(() => {
    const fetchVetProfile = async () => {
      if (!vetId) return;
      try {
        const res = await apiFetch(`${baseUrl}/api/vet/profile?vetId=${vetId}`);
        if (res.ok) {
          const data = await res.json();
          if (data) {
            setFormName(data.fullName || '');
            setFormLicense(data.pvmcNumber || '');
            setFormSpec(data.specialization || '');
            setFormAvail(data.availabilitySchedule || '');
            if (data.consultationMode) {
              setConsultationMode(data.consultationMode);
            }
            setStats({
              cases: data.stats?.cases || 0,
              prescriptions: data.stats?.prescriptions || 0,
              rating: data.stats?.rating ? `${data.stats.rating.toFixed(1)}★` : '-'
            });
            updateProfile({
              userName: data.fullName,
              fullName: data.fullName,
              license: data.pvmcNumber,
              pvmcNumber: data.pvmcNumber,
              specialization: data.specialization,
              availabilitySchedule: data.availabilitySchedule,
              consultationMode: data.consultationMode || profile.consultationMode || 'Chat + Video'
            });
          }
        }
      } catch (err) {
        console.error('Error fetching vet profile data:', err);
      } finally {
        setLoadingStats(false);
      }
    };
    void fetchVetProfile();
  }, [vetId]);

  const handleSave = async () => {
    if (activeModal === 'name' && (!formName.trim() || formName.trim().length < 3)) {
      Alert.alert(t('Error') || 'Error', t('Name must be at least 3 characters long.'));
      return;
    }
    if (activeModal === 'name' && !isEnglishName(formName.trim())) {
      Alert.alert(t('Error'), t(ENGLISH_NAME_ERROR));
      return;
    }
    if (activeModal === 'license' && (!formLicense.trim() || !/^pvmc-\d{4,}$/i.test(formLicense.trim()))) {
      Alert.alert(t('Error') || 'Error', 'License number must start with PVMC- followed by at least 4 digits (e.g. PVMC-1234).');
      return;
    }
    if (activeModal === 'specialization' && (!formSpec.trim() || formSpec.trim().length < 2)) {
      Alert.alert(t('Error') || 'Error', 'Specialization must be at least 2 characters long.');
      return;
    }
    if (activeModal === 'availability' && (!formAvail.trim() || formAvail.trim().length < 3)) {
      Alert.alert(t('Error') || 'Error', 'Schedule details must be at least 3 characters long.');
      return;
    }

    try {
      if (vetId) {
        await apiFetch(`${baseUrl}/api/vet/profile`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vetId,
            fullName: formName,
            pvmcNumber: formLicense,
            specialization: formSpec,
            availabilitySchedule: formAvail,
            consultationMode: consultationMode
          })
        });
      }
      updateProfile({
        userName: formName,
        fullName: formName,
        license: formLicense,
        pvmcNumber: formLicense,
        specialization: formSpec,
        availability: formAvail,
        availabilitySchedule: formAvail,
        consultationMode: consultationMode
      });
      setProfile(getProfile());
      setActiveModal(null);
      Alert.alert(t('Success') || 'Success', t('Profile updated successfully!') || 'Profile updated successfully!');
    } catch (err) {
      console.error('Error saving vet profile:', err);
      Alert.alert(t('Error') || 'Error', t('Failed to update profile.') || 'Failed to update profile.');
    }
  };

  const handleSelectConsultMode = async (mode) => {
    setConsultationMode(mode);
    updateProfile({ consultationMode: mode });
    setConsultModeModalVisible(false);
    try {
      if (vetId) {
        await apiFetch(`${baseUrl}/api/vet/profile`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vetId,
            fullName: formName,
            pvmcNumber: formLicense,
            specialization: formSpec,
            availabilitySchedule: formAvail,
            consultationMode: mode
          })
        });
      }
      Alert.alert(t('Success') || 'Success', `${t('Consultation mode updated to')} ${t(mode)}`);
    } catch (err) {
      console.error('Error updating consultation mode:', err);
    }
  };

  const docName = formName || profile.userName || profile.fullName || 'Doctor';

  const emailSupport = () => {
    const licenseNum = formLicense || profile.pvmcNumber || profile.license || 'Not specified';
    return openSupportEmail(
      `Vet Support Request - Dr. ${docName} (PVMC: ${licenseNum})`,
      `Dear Maveshi Sehat Support Team,\n\nDoctor Name: Dr. ${docName}\nPVMC License: ${licenseNum}\nPhone: ${profile.phone || 'N/A'}\nSpecialization: ${formSpec || profile.specialization || 'Livestock Specialist'}\n\nPlease describe your inquiry, verification request, or clinical issue below:\n\n`
    );
  };

  const whatsAppSupport = () => openSupportWhatsApp(
    `Hello Maveshi Sehat Support Team,\nI am Dr. ${docName} (PVMC: ${formLicense || profile.pvmcNumber || 'N/A'}). I need veterinary support assistance.`
  );

  const openLanguage = () => {
    if (profile.enforceAdminLanguage) {
      Alert.alert(t('Managed by Admin'), t('Language is currently set centrally by the administrator.'));
    } else {
      setLangModalVisible(true);
    }
  };
  const openEdit = () => setActiveModal('editProfile');
  const confirmLogout = () => {
    Alert.alert(t('Log Out'), t('Are you sure you want to log out?'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Log Out'), style: 'destructive', onPress: () => { void logout(navigation); } }
    ]);
  };

  const userName = profile.userName || profile.fullName || t('Veterinarian');
  const initial = userName.charAt(0).toUpperCase() || 'V';

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Profile & Settings')} back={false} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ProfileCard
          initials={initial}
          name={userName}
          role={profile.specialization || formSpec || t('Veterinarian')}
          verified={t('Verified Vet')}
          stats={[
            { label: t('Cases'), value: loadingStats ? '-' : stats.cases },
            { label: t('Prescriptions'), value: loadingStats ? '-' : stats.prescriptions },
            { label: t('Rating'), value: loadingStats ? '-' : stats.rating },
          ]}
          onEdit={openEdit}
        />

        <OtherSideRow side="vet" style={[styles.group, styles.otherSide]} />

        <Text style={styles.groupTitle}>{t('Account')}</Text>
        <View style={styles.group}>
          <SettingsRow icon="user" title={t('Edit Profile')} onPress={openEdit} />
          <SettingsRow icon="file-text" title={t('License Details')} onPress={() => setActiveModal('license')} />
          <SettingsRow icon="award" title={t('Specialization')} onPress={() => setActiveModal('specialization')} />
          <SettingsRow last icon="calendar" title={t('Availability Schedule')} onPress={() => setActiveModal('availability')} />
        </View>

        <Text style={styles.groupTitle}>{t('Preferences')}</Text>
        <View style={styles.group}>
          <SettingsRow
            icon="globe"
            title={t('Language')}
            value={profile.language === 'Urdu' ? 'اردو' : 'English'}
            onPress={openLanguage}
            right={profile.enforceAdminLanguage && <Text style={styles.adminNote}>{t('Set by Admin')}</Text>}
          />
          <NotificationsRow />
          <SettingsRow
            icon={isDark ? 'moon' : 'sun'}
            title={t('Dark Mode')}
            right={<SettingsSwitch value={isDark} onValueChange={toggleTheme} />}
          />
          <SettingsRow
            last
            icon="message-circle"
            title={t('Consultation Mode')}
            value={t(consultationMode)}
            onPress={() => setConsultModeModalVisible(true)}
          />
        </View>

        <Text style={styles.groupTitle}>{t('Support')}</Text>
        <View style={styles.group}>
          <SettingsRow icon="help-circle" title={t('Help Center')} onPress={() => setHelpCenterModalVisible(true)} />
          <SettingsRow icon="headphones" title={t('Contact Admin')} onPress={() => setContactAdminModalVisible(true)} />
          <SettingsRow last icon="shield" title={t('Privacy Policy')} onPress={() => setPrivacyModalVisible(true)} />
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={confirmLogout}>
          <Feather name="log-out" size={18} color={colors.accentRed} />
          <Text style={styles.logoutText}>{t('Log Out')}</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Editor Modal */}
      <Modal visible={activeModal !== null} animationType="slide" transparent={true} statusBarTranslucent onRequestClose={() => setActiveModal(null)}>
        <KeyboardPadding style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeModal === 'editProfile' && t('Edit Profile')}
                {activeModal === 'license' && t('License Details')}
                {activeModal === 'specialization' && t('Specialization')}
                {activeModal === 'availability' && t('Availability Schedule')}
              </Text>
              <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.modalCloseBtn}>
                <Feather name="x" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {activeModal === 'editProfile' && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{t('Full Name (in English)')}</Text>
                <TextInput style={styles.input} value={formName} onChangeText={setFormName} placeholder={t('Enter full name')} />
              </View>
            )}

            {activeModal === 'license' && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{t('License Number')}</Text>
                <TextInput style={styles.input} value={formLicense} onChangeText={setFormLicense} placeholder="e.g. VET-2023-9876" />
              </View>
            )}

            {activeModal === 'specialization' && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{t('Specialization')}</Text>
                <TextInput style={styles.input} value={formSpec} onChangeText={setFormSpec} placeholder={t('e.g. Livestock Specialist')} />
              </View>
            )}

            {activeModal === 'availability' && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{t('Schedule')}</Text>
                <TextInput style={styles.input} value={formAvail} onChangeText={setFormAvail} placeholder={t('e.g. Mon-Fri: 9 AM - 5 PM')} />
              </View>
            )}

            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveBtnText}>{t('Save Changes')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardPadding>
      </Modal>

      {/* Language Selection Modal (Available when Admin enforcement is OFF) */}
      <Modal
        animationType="slide"
        transparent={true}
        statusBarTranslucent
        visible={langModalVisible}
        onRequestClose={() => setLangModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Choose Your Language')}</Text>
              <TouchableOpacity onPress={() => setLangModalVisible(false)}>
                <Feather name="x" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {[
              { id: 'English', label: 'English' },
              { id: 'Urdu', label: 'اردو' }
            ].map((item) => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.langOption,
                  profile.language === item.id && styles.langOptionSelected
                ]}
                onPress={() => {
                  setUserLanguage(item.id);
                  setLangModalVisible(false);
                }}
              >
                <Text style={[styles.langOptionText, profile.language === item.id && styles.langOptionTextSelected]}>
                  {item.label}
                </Text>
                {profile.language === item.id && (
                  <Feather name="check" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Consultation Mode Selection Modal */}
      <InfoSheet
        styles={styles}
        visible={consultModeModalVisible}
        onClose={() => setConsultModeModalVisible(false)}
        icon="message-circle"
        title={t('Consultation Mode')}
      >
        <Text style={styles.infoModalIntro}>
          {t('Select how you wish to conduct patient consultations with livestock farmers.')}
        </Text>

        {[
          {
            id: 'Chat + Video',
            title: 'Chat + Video',
            desc: 'Enable both text messaging and live video consultation calls with farmers.'
          },
          {
            id: 'Chat Only',
            title: 'Chat Only',
            desc: 'Accept only secure text chats and electronic prescription requests.'
          },
          {
            id: 'Video Only',
            title: 'Video Only',
            desc: 'Conduct scheduled live video diagnostics and clinical inspection calls only.'
          }
        ].map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[
              styles.langOption,
              consultationMode === item.id && styles.langOptionSelected
            ]}
            onPress={() => handleSelectConsultMode(item.id)}
            activeOpacity={0.7}
          >
            <View style={styles.modeDetails}>
              <Text style={[styles.langOptionText, consultationMode === item.id && styles.langOptionTextSelected]}>
                {t(item.title)}
              </Text>
              <Text style={styles.modeDescription}>
                {t(item.desc)}
              </Text>
            </View>
            {consultationMode === item.id && (
              <Feather name="check" size={20} color={colors.primary} />
            )}
          </TouchableOpacity>
        ))}
      </InfoSheet>

      {/* 1. Help Center Modal */}
      <InfoSheet
        styles={styles}
        visible={helpCenterModalVisible}
        onClose={() => setHelpCenterModalVisible(false)}
        icon="help-circle"
        title={t('Veterinary Help Center')}
      >
        <Text style={styles.infoModalIntro}>
          {t('Find quick guidance on PVMC verification, digital prescriptions, consultation management, and clinical decision support.')}
        </Text>

        <FaqList styles={styles} items={[
          {
            id: 'license_verif',
            question: t('How is my PVMC license verified or updated?'),
            answer: t('Your Pakistan Veterinary Medical Council (PVMC) license number is submitted during registration and audited by our verification desk. You can update your degree documents, clinic location, or license renewal certificate by opening License Details or contacting Admin Support.')
          },
          {
            id: 'consult_flow',
            question: t('How do consultation requests work?'),
            answer: t('When farmers in your district submit consultation requests with symptoms and animal photos, they appear in your Consultations dashboard. You can review the clinical telemetry, accept the case, and conduct chat or video consultations.')
          },
          {
            id: 'eprescriptions',
            question: t('How are digital prescriptions generated & dispensed?'),
            answer: t('Use the Prescriptions tab to enter your clinical diagnosis, active chemical entities, dosage (mg/kg), and duration. The signed digital prescription is immediately shared with the farmer and can be dispatched to authorized partner pharmacies.')
          },
          {
            id: 'ai_cdss',
            question: t('How does the Clinical Decision Support System (CDSS) work?'),
            answer: t('The CDSS operates in doctor mode: it provides peer-level bovine differential diagnoses, pharmacological dosage guidance, withdrawal intervals, and district epidemic alerts based on active cases.')
          },
          {
            id: 'hours_mode',
            question: t('How can I adjust my availability and consultation hours?'),
            answer: t('Tap Availability Schedule under Account to set your daily consultation schedule (e.g. Mon-Fri 9 AM - 5 PM) or temporarily mark yourself as unavailable.')
          }
        ]} />

        <View style={styles.infoModalNotice}>
          <Feather name="info" size={16} color={colors.primary} />
          <Text style={styles.infoModalNoticeText}>
            {t('Need one-on-one administrative support? Tap Contact Admin below to connect directly with our technical operations desk.')}
          </Text>
        </View>
      </InfoSheet>

      {/* 2. Contact Admin Modal */}
      <InfoSheet
        styles={styles}
        visible={contactAdminModalVisible}
        onClose={() => setContactAdminModalVisible(false)}
        icon="headphones"
        title={t('Contact Platform Admin & Helpdesk')}
      >
        <Text style={styles.infoModalIntro}>
          {t('Our team helps veterinarians with account verification, consultations and using the app.')}
        </Text>

        <Text style={styles.infoModalHeading}>{t('Direct Contact Channels')}</Text>

        <TouchableOpacity style={styles.supportAction} onPress={emailSupport} activeOpacity={0.7}>
          <Feather name="mail" size={20} color={colors.primary} />
          <View style={styles.supportActionDetails}>
            <Text style={styles.supportActionTitle}>{t('Official Support Email')}</Text>
            <Text style={styles.supportActionSubtitle}>support@maveshisehat.ai</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.supportAction} onPress={openSupportPhone} activeOpacity={0.7}>
          <Feather name="phone" size={20} color={colors.primary} />
          <View style={styles.supportActionDetails}>
            <Text style={styles.supportActionTitle}>{t('Helpline Phone')}</Text>
            <Text style={styles.supportActionSubtitle}>+92 305 4758667 ({t('Helpline')})</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.supportAction} onPress={whatsAppSupport} activeOpacity={0.7}>
          <MaterialCommunityIcons name="whatsapp" size={22} color="#25D366" />
          <View style={styles.supportActionDetails}>
            <Text style={styles.supportActionTitle}>{t('WhatsApp Helpdesk')}</Text>
            <Text style={styles.supportActionSubtitle}>+92 305 4758667 ({t('Instant Chat')})</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity style={[styles.supportAction, styles.emergencyAction]} onPress={openSupportPhone} activeOpacity={0.7}>
          <Feather name="alert-triangle" size={20} color={colors.accentRed} />
          <View style={styles.supportActionDetails}>
            <Text style={[styles.supportActionTitle, styles.emergencyActionText]}>{t('Emergency Disease Outbreak Desk')}</Text>
            <Text style={styles.supportActionSubtitle}>{t('Report notifiable epizootic outbreaks (FMD, Anthrax, LSD)')}</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.accentRed} />
        </TouchableOpacity>

        <Text style={styles.infoModalHeading}>{t('Administrative Details')}</Text>
        <View style={styles.faqItem}>
          <View style={styles.infoCardBody}>
            <Text style={styles.officeHoursTitle}>
              {t('Operating Hours')}
            </Text>
            <Text style={styles.officeHoursValue}>
              {t('Monday – Saturday: 9:00 AM – 6:00 PM (PKT)')}
            </Text>

            <View style={styles.infoDivider} />

            <Text style={styles.officeHoursTitle}>
              {t('Response SLA')}
            </Text>
            <Text style={styles.officeHoursValue}>
              {t('Guaranteed response within 2 hours for verified veterinarians.')}
            </Text>

            <View style={styles.infoDivider} />

            <Text style={styles.officeHoursTitle}>
              {t('National Operations Center')}
            </Text>
            <Text style={styles.officeHoursValue}>
              {t('Maveshi Sehat AI National Livestock Center, Lahore, Punjab, Pakistan')}
            </Text>
          </View>
        </View>
      </InfoSheet>

      {/* 3. Privacy Policy Modal */}
      <InfoSheet
        styles={styles}
        visible={privacyModalVisible}
        onClose={() => setPrivacyModalVisible(false)}
        icon="shield"
        title={t('Clinical Privacy & Data Ethics')}
      >
        <Text style={styles.infoModalIntro}>
          {t('Maveshi Sehat AI is committed to maintaining strict clinical data confidentiality, patient health security, and PVMC veterinary regulatory compliance.')}
        </Text>

        <InfoSections
          styles={styles}
          sections={[
            {
              heading: t('1. Veterinary Clinical Confidentiality'),
              text: t('All clinical notes, diagnoses, and prescription history logged by doctors are strictly confidential. Animal health data is securely encrypted in transit and at rest using 256-bit AES encryption.')
            },
            {
              heading: t('2. Farmer & Patient Data Protection'),
              text: t('Contact information and location coordinates for livestock farmers are shared exclusively during active consultations to facilitate accurate diagnosis and medical care.')
            },
            {
              heading: t('3. PVMC Regulatory Compliance'),
              text: t('Digital prescriptions issued through the platform contain verifiable doctor credentials and PVMC registration tags in compliance with national veterinary medicine regulations.')
            },
            {
              heading: t('4. Security & Audit Logging'),
              text: t('Every administrative check and clinical data access is recorded in an immutable audit trail to protect practitioner integrity and prevent unauthorized record alteration.')
            },
          ]}
        />
        <View style={styles.infoModalNotice}>
          <MaterialCommunityIcons name="shield-check" size={18} color={colors.primary} />
          <Text style={styles.infoModalNoticeText}>
            {t('For privacy or regulatory inquiries, contact our Data Governance Officer at support@maveshisehat.ai.')}
          </Text>
        </View>
      </InfoSheet>

      <VetBottomNav
        active="VetProfile"
        params={{ userName: profile.userName || userName, userId: vetId }}
      />
    </View>
  );
}
