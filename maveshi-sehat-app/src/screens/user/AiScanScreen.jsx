import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Image, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import { FieldLabel, TextField } from '../../components/common/FormParts';
import KeyboardPadding from '../../components/common/KeyboardPadding';
import ScreenHeader from '../../components/common/ScreenHeader';
import { ActionButton } from '../../components/consultation/CaseParts';
import ScanResult from '../../components/scan/ScanResult';
import ScanStart from '../../components/scan/ScanStart';
import { API_BASE_URL } from '../../config';
import useSubscription from '../../hooks/useSubscription';
import { apiFetch } from '../../utils/apiClient';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import { getProfile } from '../../utils/profileStore';
import { loadRecords } from '../../utils/recordsStore';
import { useTheme } from '../../utils/themeContext';
import { t, useTranslation } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles, PHOTO_HEIGHT } from '../../styles/AiScanScreenStyles';
import useBottomSpace from '../../hooks/useBottomSpace';

const PHOTO_OPTIONS = { mediaType: 'photo', cameraType: 'back', maxWidth: 1024, maxHeight: 1024, quality: 0.8 };
const FAILED = 'The photo could not be checked. Please try again.';

const formatScanTime = (date) =>
  `${date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

/** Sends the photo. Returns `{ status, data }`; `data` is null when the answer cannot be read. */
const sendScan = async (photo, animalId, isSameAnimal) => {
  const profile = getProfile();
  const form = new FormData();
  form.append('image', { uri: photo.uri, name: photo.fileName || 'scan.jpg', type: photo.type || 'image/jpeg' });
  form.append('animalId', animalId);
  form.append('sameAnimal', isSameAnimal ? 'yes' : 'no');
  form.append('province', profile.district || profile.location || profile.province || '');
  const response = await apiFetch(`${API_BASE_URL}/api/ai/scan-disease`, { method: 'POST', body: form });
  return { status: response.status, data: await response.json().catch(() => null) };
};

/** The chosen photo, with a line moving over it while it is being checked. */
function PhotoPreview({ uri, scanning, onRemove }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const line = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!scanning) return undefined;
    line.setValue(0);
    const move = (toValue) => Animated.timing(line, { toValue, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([move(PHOTO_HEIGHT - 3), move(0)]));
    loop.start();
    return () => loop.stop();
  }, [scanning, line]);

  return (
    <View style={styles.photoBox}>
      <Image source={{ uri }} style={styles.photo} />
      {scanning ? (
        <View style={styles.overlay}>
          <Animated.View style={[styles.line, [styles.overlayBox, { transform: [{ translateY: line }] }]]} />
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={styles.overlayText}>{t('Checking the photo...')}</Text>
        </View>
      ) : (
        <TouchableOpacity style={styles.remove} onPress={onRemove} accessibilityLabel={t('Change Photo')}>
          <Feather name="x" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      )}
    </View>
  );
}

/** Disease check in three steps: photo, animal ID, result. */
export default function AiScanScreen() {
  const styles = useStyles(getStyles);
  const navigation = useNavigation();
  const { colors } = useTheme();
  const bottomSpace = useBottomSpace();
  useTranslation(); // Shows the page again when the language or a translation changes
  const { userName, userId } = getProfile();
  const [subscription, setSubscription] = useSubscription();

  const [photo, setPhoto] = useState(null);
  const [animalId, setAnimalId] = useState('');
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);

  const pickPhoto = (launcher, problem) => {
    void launcher(PHOTO_OPTIONS, ({ didCancel, errorCode, assets }) => {
      if (didCancel) return;
      if (errorCode || !assets?.[0]) {
        Alert.alert(t('Error'), t(problem));
        return;
      }
      setError('');
      setPhoto(assets[0]);
    });
  };

  const reset = () => {
    setPhoto(null);
    setResult(null);
    setError('');
  };

  /** The ID is already saved: the farmer says whether this is the same animal. */
  const askSameAnimal = (animal) => {
    const lastScan = new Date(animal.scannedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
    const details = [animal.id, t(animal.type), animal.breed, t(animal.disease), lastScan].filter(Boolean).join(' · ');
    Alert.alert(t('This animal ID is already saved'), `${details}\n\n${t('Is this the same animal?')}`, [
      { text: t('No, use another ID'), onPress: () => setError(t('Please enter a different ID for this animal.')) },
      { text: t('Yes, same animal'), onPress: () => void scan(true) }
    ]);
  };

  const scan = async (isSameAnimal = false) => {
    const tag = animalId.trim();
    if (!tag) {
      setError(t('Please enter the animal ID.'));
      return;
    }
    setError('');
    setScanning(true);
    try {
      const { status, data } = await sendScan(photo, tag, isSameAnimal);
      if (data?.limitReached) {
        setSubscription((current) => ({
          ...current,
          isUnlimited: false,
          scansRemaining: 0,
          subscriptionStatus: data.pendingApproval ? 'pending_approval' : 'free',
          hasPendingProof: !!data.pendingApproval
        }));
        reset();
      } else if (data?.success) {
        const { diagnosis } = data;
        if (data.scansRemaining !== undefined) {
          setSubscription((current) => ({ ...current, scansRemaining: data.scansRemaining, isUnlimited: data.isUnlimited }));
        }
        setResult({
          ...diagnosis,
          animalId: diagnosis.animalId || tag,
          disease: diagnosis.name,
          imageUrl: resolveAppImageUrl(diagnosis.imageUrl) || photo.uri,
          date: formatScanTime(new Date())
        });
        if (diagnosis.isCattle !== false) void loadRecords(userName);
      } else if (data?.code === 'ANIMAL_ID_USED') {
        askSameAnimal(data.animal);
      } else if (data?.code === 'ANIMAL_TYPE_DIFFERS') {
        setError(t(data.error));
      } else {
        setError(t(status === 413 ? 'This photo is too large. Please choose another one.' : FAILED));
      }
    } catch {
      setError(t('Please check your internet connection and try again.'));
    } finally {
      setScanning(false);
    }
  };

  const scanAnother = () => {
    if (result.isCattle !== false) setAnimalId('');
    reset();
  };

  const footer = () => {
    if (!result) return <ActionButton icon="search" label={t('Check for disease')} busy={scanning} onPress={() => scan()} style={styles.grow} />;
    if (result.isCattle === false) return <ActionButton icon="camera" label={t('Try another photo')} onPress={scanAnother} style={styles.grow} />;
    return (
      <>
        <ActionButton kind={result.detected ? 'secondary' : 'primary'} label={t('Scan Again')} onPress={scanAnother} style={styles.grow} />
        <ActionButton
          kind={result.detected ? 'primary' : 'secondary'}
          label={t('Consult Vet')}
          onPress={() => navigation.navigate('VeterinariansList', { userName, userId, initialRecord: result })}
          style={styles.grow}
        />
      </>
    );
  };

  return (
    <KeyboardPadding style={styles.screen}>
      <ScreenHeader title={t('AI Disease Detection')} />
      <ScrollView
        key={result ? 'result' : 'photo'}
        style={styles.grow}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!photo && (
          <ScanStart
            subscription={subscription}
            onCamera={() => pickPhoto(launchCamera, 'The camera could not be opened. Please allow it in your phone settings.')}
            onGallery={() => pickPhoto(launchImageLibrary, 'The gallery could not be opened. Please try again.')}
          />
        )}
        {photo && !result && (
          <>
            <PhotoPreview uri={photo.uri} scanning={scanning} onRemove={reset} />
            <FieldLabel>{t('Animal ID')}</FieldLabel>
            <TextField
              value={animalId}
              onChangeText={(text) => {
                setAnimalId(text);
                setError('');
              }}
              placeholder={t('Ear tag or name, e.g. COW-101')}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={40}
              editable={!scanning}
              error={error}
            />
          </>
        )}
        {result && <ScanResult result={result} photoUri={photo.uri} />}
      </ScrollView>
      {photo ? (
        <View style={[styles.footer, styles.footerColors, bottomSpace]}>
          {footer()}
        </View>
      ) : (
        <FarmerBottomNav active="AiScan" params={{ userName, userId }} />
      )}
    </KeyboardPadding>
  );
}
