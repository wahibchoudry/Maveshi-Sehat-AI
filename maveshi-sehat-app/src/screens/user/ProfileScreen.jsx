import React, { useState, useEffect } from 'react';
import {
  View,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
} from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import ScreenHeader from '../../components/common/ScreenHeader';
import SettingsRow from '../../components/common/SettingsRow';
import SettingsSwitch from '../../components/common/SettingsSwitch';
import NotificationsRow from '../../components/common/NotificationsRow';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile, updateProfile, setUserLanguage } from '../../utils/profileStore';
import { ENGLISH_NAME_ERROR, isEnglishName } from '../../utils/personName';
import { logout } from '../../utils/logout';
import { t, useTranslation } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/ProfileScreenStyles';
import { openSupportEmail, openSupportPhone, openSupportWhatsApp } from '../../utils/support';
import { FaqList, InfoSections, InfoSheet } from '../../components/common/InfoModalParts';
import { useSyncedRecords } from '../../hooks/useSyncedRecords';
import useSubscription, { describePlan } from '../../hooks/useSubscription';
import { apiFetch } from '../../utils/apiClient';
import { API_BASE_URL } from '../../config';
import OtherSideRow from '../../components/account/OtherSideRow';
import ProfileCard from '../../components/common/ProfileCard';
import useConsultations from '../../hooks/useConsultations';
import KeyboardPadding from '../../components/common/KeyboardPadding';

export default function ProfileScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};
  const userId = params.userId || 'user_123';

  const { isDark, colors, toggleTheme } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const { items: consultations } = useConsultations('farmer');

  const [profile, setProfile] = useState(getProfile());
  const [records] = useSyncedRecords(setProfile);
  const [subscription] = useSubscription();
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [langModalVisible, setLangModalVisible] = useState(false);
  const [legalModalVisible, setLegalModalVisible] = useState(false);
  const [supportModalVisible, setSupportModalVisible] = useState(false);

  useTranslation(); // Shows the screen again when the language changes

  // Edit form states
  const [savingProfile, setSavingProfile] = useState(false);
  const [editName, setEditName] = useState(profile.userName);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [editLocation, setEditLocation] = useState(profile.location);

  useEffect(() => {
    setEditName(profile.userName);
    setEditPhone(profile.phone);
    setEditLocation(profile.location);
  }, [profile]);

  const totalScans = records.length;
  const uniqueAnimals = new Set(records.map(r => r.animalId)).size;

  const getInitials = (name) => {
    if (!name) return 'MA';
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const handleSaveProfile = async () => {
    if (!editName.trim() || editName.trim().length < 3) {
      Alert.alert(t('Error'), t('Name must be at least 3 characters long.'));
      return;
    }
    if (!isEnglishName(editName.trim())) {
      Alert.alert(t('Error'), t(ENGLISH_NAME_ERROR));
      return;
    }
    const cleanPhone = (editPhone || '').trim().replace(/[\s\-]/g, '');
    if (!/^(03\d{9}|\+923\d{9})$/.test(cleanPhone)) {
      Alert.alert(t('Error'), t('Please enter a valid Pakistani mobile number (e.g. 03001234567).'));
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/farmer/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editName.trim(),
          phoneNumber: cleanPhone,
          district: (editLocation || '').trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile.');

      updateProfile({
        userName: data.profile.fullName,
        fullName: data.profile.fullName,
        phone: data.profile.phoneNumber,
        location: data.profile.district
      });
      setEditModalVisible(false);
      Alert.alert(t('Success'), t('Saved successfully'));
    } catch (err) {
      Alert.alert(t('Error'), t(err.message));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t('Log Out'),
      t('Are you sure you want to log out?'),
      [
        { text: t('Cancel'), style: "cancel" },
        { 
          text: t('Log Out'), 
          style: "destructive", 
          onPress: () => { void logout(navigation); }
        }
      ]
    );
  };

  const currentLang = profile.language === 'Urdu' ? 'Urdu' : 'English';

  const openEdit = () => setEditModalVisible(true);
  const openLanguage = () => {
    if (profile.enforceAdminLanguage) {
      Alert.alert(t('Managed by Admin'), t('Language is currently set centrally by the administrator.'));
    } else {
      setLangModalVisible(true);
    }
  };

  const emailSupport = () => openSupportEmail(
    'Maveshi Sehat support request',
    `Hello Maveshi Sehat Support,\n\nFarmer: ${profile.userName}\nPhone: ${profile.phone}\n\nHow can we help?\n`
  );

  const whatsAppSupport = () => openSupportWhatsApp(
    `Hello Maveshi Sehat Support,\nFarmer: ${profile.userName || 'N/A'}\nPhone: ${profile.phone || 'N/A'}\nHow can we help?`
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Profile & Settings')} back={false} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ProfileCard
          initials={getInitials(profile.userName)}
          name={profile.userName}
          role={t('Farmer')}
          stats={[
            { label: t('Livestock'), value: uniqueAnimals },
            { label: t('AI Scans'), value: totalScans },
            { label: t('Consultations'), value: consultations.length },
          ]}
          onEdit={openEdit}
        />

        <OtherSideRow side="farmer" style={[styles.group, styles.otherSide]} />

        <Text style={styles.groupTitle}>{t('Account')}</Text>
        <View style={styles.group}>
          <SettingsRow icon="user" title={t('Edit Profile')} onPress={openEdit} />
          <SettingsRow icon="phone" title={t('Phone Number')} value={profile.phone} onPress={openEdit} />
          <SettingsRow icon="map-pin" title={t('Location')} value={profile.location} onPress={openEdit} />
          <SettingsRow
            icon="credit-card"
            title={t('Subscription')}
            value={subscription ? describePlan(subscription) : null}
            onPress={() => navigation.navigate('Subscription')}
          />
          <SettingsRow
            last
            icon="package"
            title={t('My Medicine Orders')}
            value={t('Track active & previous pharmacy orders')}
            onPress={() => navigation.navigate('OrderHistory', { userId: profile.userId, phone: profile.phone })}
          />
        </View>

        <Text style={styles.groupTitle}>{t('Preferences')}</Text>
        <View style={styles.group}>
          <SettingsRow
            icon="globe"
            title={t('Language')}
            value={currentLang === 'Urdu' ? 'اردو' : 'English'}
            onPress={openLanguage}
            right={profile.enforceAdminLanguage && <Text style={styles.adminNote}>{t('Set by Admin')}</Text>}
          />
          <NotificationsRow />
          <SettingsRow
            last
            icon={isDark ? 'moon' : 'sun'}
            title={t('Dark Mode')}
            right={<SettingsSwitch value={isDark} onValueChange={toggleTheme} />}
          />
        </View>

        <Text style={styles.groupTitle}>{t('Support')}</Text>
        <View style={styles.group}>
          <SettingsRow icon="shield" title={t('Terms & Privacy')} onPress={() => setLegalModalVisible(true)} />
          <SettingsRow last icon="help-circle" title={t('Help & Support')} onPress={() => setSupportModalVisible(true)} />
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Feather name="log-out" size={18} color={colors.accentRed} />
          <Text style={styles.logoutText}>{t('Log Out')}</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        statusBarTranslucent
        visible={editModalVisible}
        onRequestClose={() => setEditModalVisible(false)}
      >
        <KeyboardPadding style={styles.modalBg}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Edit Profile')}</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Feather name="x" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.form}>
              <Text style={styles.inputLabel}>{t('Full Name (in English)')}</Text>
              <TextInput
                style={styles.textInput}
                value={editName}
                onChangeText={setEditName}
                placeholder={t('Enter Full Name')}
                placeholderTextColor={colors.inputPlaceholder}
              />

              <Text style={styles.inputLabel}>{t('Phone Number')}</Text>
              <TextInput
                style={styles.textInput}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder={t('Enter Phone Number')}
                placeholderTextColor={colors.inputPlaceholder}
                keyboardType="phone-pad"
              />

              <Text style={styles.inputLabel}>{t('Location')}</Text>
              <TextInput
                style={styles.textInput}
                value={editLocation}
                onChangeText={setEditLocation}
                placeholder={t('Enter Location (City, Province)')}
                placeholderTextColor={colors.inputPlaceholder}
              />
            </ScrollView>

            <TouchableOpacity style={[styles.primaryButton, savingProfile && styles.buttonBusy]} onPress={handleSaveProfile} disabled={savingProfile}>
              <Text style={styles.primaryButtonText}>{t('Save Changes')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardPadding>
      </Modal>

      {/* Clean 2-Language Selection Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        statusBarTranslucent
        visible={langModalVisible}
        onRequestClose={() => setLangModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Choose Your Language')}</Text>
              <TouchableOpacity onPress={() => setLangModalVisible(false)}>
                <Feather name="x" size={24} color={colors.textSecondary} />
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
                  currentLang === item.id && styles.langOptionSelected
                ]}
                onPress={() => {
                  setUserLanguage(item.id);
                  setLangModalVisible(false);
                }}
              >
                <Text style={[styles.langOptionText, currentLang === item.id && styles.langOptionTextSelected]}>
                  {item.label}
                </Text>
                {currentLang === item.id && (
                  <Feather name="check" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      <InfoSheet
        styles={styles}
        visible={legalModalVisible}
        onClose={() => setLegalModalVisible(false)}
        icon="shield"
        title={t('Terms & Privacy')}
      >
        <Text style={styles.infoModalUpdated}>{t('Last updated')}: {t('10 October 2026')}</Text>
        <InfoSections
          styles={styles}
          sections={[
            {
              heading: t('Your privacy matters'),
              text: t('Maveshi Sehat uses your account details and livestock health information to provide animal-health guidance, records, consultations, and support.')
            },
            {
              heading: t('Information we use'),
              text: t('We use your name, phone number, location, uploaded images, scan results, consultation messages, and prescriptions to provide the features you request.')
            },
            {
              heading: t('Your choices'),
              text: t('You can update your profile, control notifications, change language when available, and contact support about your account or data.')
            },
            {
              heading: t('Acceptable use'),
              text: t('Use the service responsibly. AI guidance is informational and does not replace an in-person veterinary examination or emergency care.')
            },
          ]}
        />
        <View style={styles.infoModalNotice}>
          <Feather name="info" size={16} color={colors.primary} />
          <Text style={styles.infoModalNoticeText}>{t('By continuing to use Maveshi Sehat, you agree to use the service lawfully and responsibly.')}</Text>
        </View>
      </InfoSheet>

      <InfoSheet
        styles={styles}
        visible={supportModalVisible}
        onClose={() => setSupportModalVisible(false)}
        icon="help-circle"
        title={t('Help & Support')}
      >
        <Text style={styles.infoModalIntro}>{t('Find quick answers or contact the Maveshi Sehat team.')}</Text>
        <FaqList styles={styles} items={[
          {
            id: 'scan',
            question: t('How do I save an AI scan?'),
            answer: t('Open an AI scan result and choose Save to Records. Saved results are available from the Records section.')
          },
          {
            id: 'consultation',
            question: t('How do consultations work?'),
            answer: t('Choose a veterinarian, submit your request, and wait for approval. You can open the consultation chat after the veterinarian approves it.')
          },
          {
            id: 'privacy',
            question: t('Who can see my consultation messages?'),
            answer: t('Your consultation messages and prescriptions are shared with the veterinarian connected to that consultation so they can provide care.')
          }
        ]} />
        <Text style={styles.infoModalHeading}>{t('Contact support')}</Text>
        <Text style={styles.infoModalText}>{t('Our support team can help with account access, consultations, records, and app issues.')}</Text>
        <TouchableOpacity style={styles.supportAction} onPress={emailSupport}>
          <Feather name="mail" size={18} color={colors.primary} />
          <View style={styles.supportActionDetails}>
            <Text style={styles.supportActionTitle}>{t('Email support')}</Text>
            <Text style={styles.supportActionSubtitle}>support@maveshisehat.ai</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.supportAction} onPress={openSupportPhone}>
          <Feather name="phone" size={18} color={colors.primary} />
          <View style={styles.supportActionDetails}>
            <Text style={styles.supportActionTitle}>{t('Call support')}</Text>
            <Text style={styles.supportActionSubtitle}>+92 305 4758667</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.supportAction} onPress={whatsAppSupport}>
          <MaterialCommunityIcons name="whatsapp" size={20} color="#25D366" />
          <View style={styles.supportActionDetails}>
            <Text style={styles.supportActionTitle}>{t('WhatsApp Support')}</Text>
            <Text style={styles.supportActionSubtitle}>+92 305 4758667</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </InfoSheet>

      <FarmerBottomNav active="Profile" params={{ userName: profile.userName, userId }} />
    </View>
  );
}
