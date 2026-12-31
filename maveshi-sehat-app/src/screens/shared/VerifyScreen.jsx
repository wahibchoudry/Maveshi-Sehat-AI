import React, { useState, useRef, useEffect } from 'react';
import { View, TouchableOpacity, Platform, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/VerifyScreenStyles';
import ScreenHeader from '../../components/common/ScreenHeader';
import KeyboardPadding from '../../components/common/KeyboardPadding';

const baseUrl = 'https://maveshi-sehat-api.onrender.com';

export default function VerifyScreen() {
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const { email, role, userName, otp: initialOtp } = route.params || {};
  const [currentOtp, setCurrentOtp] = useState(initialOtp || null);
  const [code, setCode] = useState(['', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const inputRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];

  useEffect(() => {
    let interval = null;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else {
      setCanResend(true);
      if (interval) clearInterval(interval);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timer]);

  const handleChange = (text, index) => {
    const newCode = [...code];
    newCode[index] = text;
    setCode(newCode);

    if (text && index < 3) {
      inputRefs[index + 1].current.focus();
    }
  };

  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs[index - 1].current.focus();
    }
  };

  const handleResendOtp = async () => {
    if (!email) {
      return Platform.OS === 'web' ? alert('Email address missing.') : Alert.alert(t('Error'), t('Email address missing.'));
    }
    setResending(true);
    try {
      const response = await fetch(`${baseUrl}/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to resend OTP');

      if (data.otp) {
        setCurrentOtp(data.otp);
      }

      if (Platform.OS === 'web') {
        alert('A new 4-digit verification code has been sent to your email.');
      } else {
        Alert.alert(t('Code Sent'), t('A new 4-digit verification code has been sent to your email. Check your Inbox or Spam folder.'));
      }
      setTimer(60);
      setCanResend(false);
    } catch (err) {
      if (Platform.OS === 'web') {
        alert('Resend Error: ' + err.message);
      } else {
        Alert.alert(t('Resend Error'), t(err.message));
      }
    } finally {
      setResending(false);
    }
  };

  const handleVerify = async () => {
    const otpValue = code.join('');
    if (otpValue.length < 4) {
      return Platform.OS === 'web' ? alert('Please enter the 4-digit code.') : Alert.alert(t('Error'), t('Please enter the 4-digit code.'));
    }

    setLoading(true);
    try {
      const response = await fetch(`${baseUrl}/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: otpValue })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Verification failed');

      if (Platform.OS === 'web') {
        alert('Account Verified Successfully! Welcome to Maveshi Sehat.');
      } else {
        Alert.alert(t('Success'), t('Account Verified Successfully! Welcome to Maveshi Sehat.'));
      }

      if (role === 'vet') {
        navigation.navigate('VetDashboard', { userName });
      } else {
        navigation.navigate('Dashboard', { userName });
      }
    } catch (error) {
      if (Platform.OS === 'web') {
        alert('Verification Error: ' + error.message);
      } else {
        Alert.alert(t('Verification Error'), t(error.message));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Verify Account')} onBack={() => navigation.goBack()} />
      <KeyboardPadding style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">

          <View style={styles.cardContainer}>
            <View style={styles.iconContainer}>
              <Feather name="shield" size={32} color={colors.primary} />
            </View>
            <Text style={styles.instructionText}>{t('Enter 4-digit code sent to')}</Text>
            <Text style={styles.phoneNumber}>{email || '+92 300 1234567'}</Text>

            <View style={styles.pleaseCheckYourRow}>
              <Feather name="mail" size={18} color={colors.primary} style={styles.cardContainerIcon} />
              <Text style={styles.pleaseCheckYourText}>
                {t('Please check your email Inbox and Spam / Junk folder for the 4-digit code.')}
              </Text>
            </View>

            <View style={styles.otpContainer}>
              {code.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={inputRefs[index]}
                  style={styles.otpInput}
                  keyboardType="number-pad"
                  maxLength={1}
                  value={digit}
                  onChangeText={(text) => handleChange(text, index)}
                  onKeyPress={(e) => handleKeyPress(e, index)}
                />
              ))}
            </View>

            {canResend ? (
              <TouchableOpacity onPress={handleResendOtp} disabled={resending} style={styles.sendingCodeButton}>
                <Text style={styles.resendLink}>
                  {resending ? t('Sending code...') : t('Resend OTP Code')}
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.timerText}>
                {t('Resend code in')} <Text style={styles.timerHighlight}>{timer} {t('seconds')}</Text>
              </Text>
            )}

            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.verifyContinueButton]}
              activeOpacity={0.9}
              onPress={handleVerify}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>{t('Verify & Continue')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardPadding>
    </View>
  );
}
