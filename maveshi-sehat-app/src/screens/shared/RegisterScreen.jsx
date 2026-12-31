import React, { useState } from 'react';
import { View, TouchableOpacity, ScrollView, Alert, Modal, FlatList } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import { useNavigation } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { t, useTranslation } from '../../utils/translate';
import { ENGLISH_NAME_ERROR, isEnglishName } from '../../utils/personName';
import { useTheme } from '../../utils/themeContext';
import { API_BASE_URL } from '../../config';
import useVetDetails from '../../hooks/useVetDetails';
import VetDetailsFields from '../../components/account/VetDetailsFields';
import { getStyles } from '../../styles/RegisterScreenStyles';
import { useAuthBack } from '../../hooks/useAuthBack';
import ScreenHeader from '../../components/common/ScreenHeader';
import KeyboardPadding from '../../components/common/KeyboardPadding';

export default function RegisterScreen() {
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  useTranslation(); // Shows the screen again when the language changes

  const handleBack = useAuthBack();

  const [role, setRole] = useState('farmer'); 
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [district, setDistrict] = useState('');
  const [isDistrictModalVisible, setDistrictModalVisible] = useState(false);
  const districts = ['Lahore', 'Karachi', 'Islamabad', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Rawalpindi', 'Gujranwala', 'Sialkot'];
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  
  const vetForm = useVetDetails(setErrorMsg);

  const handleRegister = async () => {
    setErrorMsg(''); 

    if (!fullName.trim() || !phoneNumber.trim() || !email.trim() || !password.trim()) {
      return setErrorMsg('Please fill in all required fields');
    }
    
    if (fullName.trim().length < 3) {
      return setErrorMsg('Full Name must be at least 3 characters long');
    }
    if (!isEnglishName(fullName.trim())) return setErrorMsg(ENGLISH_NAME_ERROR);

    const cleanPhone = phoneNumber.trim().replace(/[\s\-]/g, '');
    const pkPhoneRegex = /^(03\d{9}|\+923\d{9})$/;
    if (!pkPhoneRegex.test(cleanPhone)) {
      return setErrorMsg('Please enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567)');
    }

    const emailRegex = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
    if (!emailRegex.test(email.trim())) {
      return setErrorMsg('Please enter a valid email address (e.g. name@example.com)');
    }

    if (!district.trim()) {
      return setErrorMsg('Please select your District');
    }

    if (password.length < 6) {
      return setErrorMsg('Password must be at least 6 characters long');
    }
    if (password !== confirmPassword) {
      return setErrorMsg('Passwords do not match!');
    }

    if (role === 'vet') {
      const problem = vetForm.findProblem();
      if (problem) return setErrorMsg(problem);
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          fullName: fullName.trim(),
          phoneNumber, 
          email, 
          district, 
          role, 
          password,
          ...(role === 'vet' && vetForm.details)
        })
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Registration failed');
      }

      if (role === 'vet') {
        Alert.alert(
            t('Registration Pending'),
            t('Your Vet registration is pending Admin Approval. You can login once your credentials are verified.'),
            [{ text: t('OK'), onPress: () => navigation.navigate('Login') }]
          );
      } else {
        navigation.navigate('Verify', { 
          email: data.email, 
          role: role, 
          userName: fullName,
          otp: data.otp 
        });
      }
    } catch (error) {
      setErrorMsg(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Create Account')} onBack={handleBack} />
      <KeyboardPadding style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">

          
          <View style={styles.cardContainer}>
            
            
            {/* Full Name */}
            <Text style={styles.label}>{t('Full Name (in English)')}</Text>
            <View style={styles.inputContainer}>
              <Feather name="user" size={20} color={colors.primary} style={styles.inputIcon} />
              <TextInput 
                style={styles.input}
                placeholder={t('Enter Full Name')}
                placeholderTextColor={colors.inputPlaceholder}
                value={fullName}
                onChangeText={setFullName}
              />
            </View>

            {/* Email */}
            <Text style={styles.label}>{t('Email Address')}</Text>
            <View style={styles.inputContainer}>
              <Feather name="mail" size={20} color={colors.primary} style={styles.inputIcon} />
              <TextInput 
                style={styles.input}
                placeholder={t('Email')}
                placeholderTextColor={colors.inputPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
            </View>

            {/* Phone Number */}
            <Text style={styles.label}>{t('Phone Number')}</Text>
            <View style={styles.inputContainer}>
              <Feather name="phone" size={20} color={colors.primary} style={styles.inputIcon} />
              <TextInput 
                style={styles.input}
                placeholder="+92 300 1234567"
                placeholderTextColor={colors.inputPlaceholder}
                keyboardType="phone-pad"
                value={phoneNumber}
                onChangeText={setPhoneNumber}
              />
            </View>

            {/* District */}
            <Text style={styles.label}>{t('District')}</Text>
            <TouchableOpacity style={styles.inputContainer} activeOpacity={0.8} onPress={() => setDistrictModalVisible(true)}>
              <Feather name="map-pin" size={20} color={colors.primary} style={styles.inputIcon} />
              <Text style={[styles.input, [styles.selectDistrictText, district ? styles.selectDistrictTextOn : styles.selectDistrictTextOff]]}>
                {district || t('Select District')}
              </Text>
              <Feather name="chevron-down" size={20} color={colors.textSecondary} />
            </TouchableOpacity>

            {/* Role Selection */}
            <Text style={styles.label}>{t('Role')}</Text>
            <View style={styles.roleContainer}>
              <TouchableOpacity 
                style={[styles.roleButton, role === 'farmer' && styles.roleButtonActive]}
                onPress={() => setRole('farmer')}
                activeOpacity={0.8}
              >
                <Text style={[
                  styles.roleText, 
                  role === 'farmer' && styles.roleTextActive
                ]}>
                  {t('Farmer')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.roleButton, role === 'vet' && styles.roleButtonActive]}
                onPress={() => setRole('vet')}
                activeOpacity={0.8}
              >
                <Text style={[
                  styles.roleText, 
                  role === 'vet' && styles.roleTextActive
                ]}>
                  {t('Vet')}
                </Text>
              </TouchableOpacity>
            </View>


            {/* Vet Specific Fields */}
            {role === 'vet' && <VetDetailsFields form={vetForm} />}

            {/* Password */}
            <Text style={styles.label}>{t('Password')}</Text>
            <View style={styles.inputContainer}>
              <Feather name="lock" size={20} color={colors.primary} style={styles.inputIcon} />
              <TextInput 
                style={styles.input}
                placeholder={t('Enter password')}
                placeholderTextColor={colors.inputPlaceholder}
                secureTextEntry={true}
                value={password}
                onChangeText={setPassword}
              />
            </View>

            {/* Confirm Password */}
            <Text style={styles.label}>{t('Confirm Password')}</Text>
            <View style={styles.inputContainer}>
              <Feather name="lock" size={20} color={colors.primary} style={styles.inputIcon} />
              <TextInput 
                style={styles.input}
                placeholder={t('Confirm Password')}
                placeholderTextColor={colors.inputPlaceholder}
                secureTextEntry={true}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
            </View>

            
            {errorMsg ? (
              <View style={styles.errorContainer}>
                <Feather name="alert-circle" size={16} color={colors.accentRed} />
                <Text style={styles.errorText}>{t(errorMsg)}</Text>
              </View>
            ) : null}

            
            <TouchableOpacity 
              style={[styles.primaryButton, loading && styles.creatingAccountButton]} 
              activeOpacity={0.9}
              onPress={handleRegister}
              disabled={loading || !!vetForm.uploading}
            >
              <Text style={styles.primaryButtonText}>
                {loading ? t('Creating Account...') : t('Create Account')}
              </Text>
            </TouchableOpacity>

            
            <View style={styles.loginContainer}>
              <Text style={styles.loginText}>
                {t('Already have an account?')}{' '}
              </Text>
              <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                <Text style={styles.loginLink}>
                  {t('Login')}
                </Text>
              </TouchableOpacity>
            </View>

          </View>
        </ScrollView>
      </KeyboardPadding>

      
      <Modal visible={isDistrictModalVisible} transparent={true} statusBarTranslucent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('Select District')}</Text>
            <FlatList
              data={districts}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity 
                  style={styles.modalItem}
                  onPress={() => {
                    setDistrict(item);
                    setDistrictModalVisible(false);
                  }}
                >
                  <Text style={[styles.modalItemText, district === item && styles.modalItemTextSelected]}>{item}</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setDistrictModalVisible(false)}>
              <Text style={styles.modalCloseText}>{t('Cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </View>
  );
}
