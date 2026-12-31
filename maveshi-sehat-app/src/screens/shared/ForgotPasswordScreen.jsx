import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { t, useTranslation, subscribeTranslation } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/ForgotPasswordScreenStyles';
import ScreenHeader from '../../components/common/ScreenHeader';
import KeyboardPadding from '../../components/common/KeyboardPadding';

const BASE_URL = 'https://maveshi-sehat-api.onrender.com';

export default function ForgotPasswordScreen() {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const route = useRoute();
  useTranslation(); // Shows the screen again when the language changes
  const { colors, isDark } = useTheme();
  const [, setTick] = useState(0);


  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState(route.params?.initialIdentifier || '');
  const [targetEmail, setTargetEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  useEffect(() => {
    return subscribeTranslation(() => setTick(t => t + 1));
  }, []);

  useEffect(() => {
    let interval;
    if (step === 2 && timer > 0) {
      interval = setInterval(() => {
        setTimer(prev => prev - 1);
      }, 1000);
    } else if (timer === 0) {
      setCanResend(true);
    }
    return () => clearInterval(interval);
  }, [step, timer]);

  const safeFetch = async (endpoint, payload) => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const rawText = await response.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error('Server returned an unexpected response. Please try again.');
    }

    if (!response.ok) {
      throw new Error(data.error || data.message || 'Operation failed');
    }

    return data;
  };

  // Step 1: Request Code
  const handleRequestCode = async () => {
    setErrorMsg('');
    const cleanId = identifier.trim();
    if (!cleanId) {
      setErrorMsg(t('Please enter your phone number or email'));
      return;
    }

    setLoading(true);
    try {
      const data = await safeFetch('/forgot-password', { identifier: cleanId });
      setTargetEmail(data.email);
      setTimer(60);
      setCanResend(false);
      setStep(2);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify Code
  const handleVerifyCode = async () => {
    setErrorMsg('');
    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length < 4) {
      setErrorMsg(t('Please enter the 4-digit verification code'));
      return;
    }

    setLoading(true);
    try {
      await safeFetch('/verify-reset-code', { email: targetEmail, otp: cleanOtp });
      setStep(3);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Set New Password
  const handleResetPassword = async () => {
    setErrorMsg('');
    if (!newPassword.trim()) {
      setErrorMsg(t('Please enter a new password'));
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg(t('Password must be at least 6 characters long'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg(t('Passwords do not match'));
      return;
    }

    setLoading(true);
    try {
      await safeFetch('/reset-password', {
        email: targetEmail,
        otp: otp.trim(),
        newPassword: newPassword.trim()
      });

      Alert.alert(
        t('Success'),
        t('Password reset successfully! You can now log in with your new password.'),
        [
          {
            text: t('Login Now'),
            onPress: () => navigation.navigate('Login')
          }
        ]
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!canResend) return;
    setErrorMsg('');
    setLoading(true);
    try {
      await safeFetch('/forgot-password', { identifier: targetEmail });
      setTimer(60);
      setCanResend(false);
      Alert.alert(
        t('Code Resent'),
        t('A fresh verification code has been dispatched to your email.')
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    if (step > 1) setStep(step - 1);
    else navigation.goBack();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Reset Password')} onBack={goBack} />
      <KeyboardPadding style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">

          <View style={styles.cardContainer}>
            <Text style={styles.subTitle}>
              {step === 1 && t('Enter your registered phone number or email to receive a verification code.')}
              {step === 2 && t('Enter the 4-digit verification code sent to your email.')}
              {step === 3 && t('Create a secure new password for your account.')}
            </Text>

            {/* Error Message Banner */}
            {errorMsg ? (
              <View style={styles.errorContainer}>
                <Feather name="alert-circle" size={18} color={colors.accentRed} />
                <Text style={styles.errorText}>{t(errorMsg)}</Text>
              </View>
            ) : null}

            {/* STEP 1: Enter Identifier */}
            {step === 1 && (
              <View>
                <Text style={styles.label}>
                  {t('Phone Number or Email')}
                </Text>
                <View style={styles.inputContainer}>
                  <Feather
                    name={identifier.includes('@') ? 'mail' : 'phone'}
                    size={20}
                    color={colors.primary}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder={t('03001234567 or email@domain.com')}
                    placeholderTextColor={colors.inputPlaceholder}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={identifier}
                    onChangeText={setIdentifier}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, loading && styles.sendResetCodeButton]}
                  activeOpacity={0.88}
                  onPress={handleRequestCode}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {t('Send Reset Code')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* STEP 2: Enter OTP */}
            {step === 2 && (
              <View>
                <View style={styles.infoBanner}>
                  <Feather name="mail" size={20} color={colors.primary} />
                  <Text style={styles.infoBannerText}>
                    {t('We sent a 4-digit code to:') + '\n'}
                    <Text style={styles.infoBannerEmail}>{targetEmail}</Text>
                  </Text>
                </View>

                <Text style={styles.label}>
                  {t('4-Digit Verification Code')}
                </Text>
                <View style={styles.inputContainer}>
                  <Feather name="key" size={20} color={colors.primary} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, styles.otpInput]}
                    placeholder="• • • •"
                    placeholderTextColor={colors.inputPlaceholder}
                    keyboardType="number-pad"
                    maxLength={4}
                    value={otp}
                    onChangeText={setOtp}
                  />
                </View>

                {/* Timer & Resend */}
                <View style={styles.timerRow}>
                  {timer > 0 ? (
                    <Text style={styles.timerText}>
                      {`${t('Resend code in')} ${timer} ${t('seconds')}`}
                    </Text>
                  ) : (
                    <TouchableOpacity onPress={handleResend} disabled={loading}>
                      <Text style={styles.resendLink}>
                        {t('Resend Code Now')}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, loading && styles.sendResetCodeButton]}
                  activeOpacity={0.88}
                  onPress={handleVerifyCode}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {t('Verify Code')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* STEP 3: Set New Password */}
            {step === 3 && (
              <View>
                <Text style={styles.label}>
                  {t('New Password')}
                </Text>
                <View style={styles.inputContainer}>
                  <Feather name="lock" size={20} color={colors.primary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder={t('At least 6 characters')}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showPassword}
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                    <Feather name={showPassword ? 'eye-off' : 'eye'} size={20} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>
                  {t('Confirm New Password')}
                </Text>
                <View style={styles.inputContainer}>
                  <Feather name="check-circle" size={20} color={colors.primary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder={t('Re-enter new password')}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showConfirmPassword}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                  />
                  <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeIcon}>
                    <Feather name={showConfirmPassword ? 'eye-off' : 'eye'} size={20} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, loading && styles.sendResetCodeButton]}
                  activeOpacity={0.88}
                  onPress={handleResetPassword}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {t('Set New Password')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* Back to Login Link */}
            <View style={styles.bottomRow}>
              <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                <Text style={styles.backToLoginText}>
                  {t('Back to Login')}
                </Text>
              </TouchableOpacity>
            </View>

          </View>
        </ScrollView>
      </KeyboardPadding>
    </View>
  );
}
