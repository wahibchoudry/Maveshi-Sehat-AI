import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View, FlatList, TouchableOpacity, StatusBar, Alert, Linking } from 'react-native';
import { Text } from '../../components/common/Text';
import DirectionIcon from '../../components/common/DirectionIcon';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { pick, types, isCancel } from '@react-native-documents/picker';
import { t } from '../../utils/translate';
import { getProfile } from '../../utils/profileStore';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/ChatScreenStyles';

// Custom Hooks & Sub-Components
import useAgoraCall from '../../hooks/useAgoraCall';
import ChatMessageItem from '../../components/chat/ChatMessageItem';
import KeyboardPadding from '../../components/common/KeyboardPadding';
import ChatInputBar from '../../components/chat/ChatInputBar';
import PrescriptionModal from '../../components/chat/PrescriptionModal';
import VaccinationForm from '../../components/vaccination/VaccinationForm';
import AiScanDetailsModal from '../../components/chat/AiScanDetailsModal';
import VideoCallModal from '../../components/chat/VideoCallModal';
import AudioCallModal from '../../components/chat/AudioCallModal';
import ClinicalResolutionModal from '../../components/chat/ClinicalResolutionModal';
import RatingReviewModal from '../../components/chat/RatingReviewModal';
import { caseAnimal } from '../../utils/vaccinations';
import { createSocket } from '../../utils/apiClient';
import { uploadImage } from '../../utils/uploadImage';
import { ActionButton, ListState, StatusPill } from '../../components/consultation/CaseParts';
import { CaseResult, ScanRow } from '../../components/consultation/CaseInfo';
import {
  confirmFollowUp, consultationRequest, doctorName, initialOf, isActive, isPending, parseRecord, showError
} from '../../utils/consultations';
import useBottomSpace from '../../hooks/useBottomSpace';

function Chat() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};
  const bottomSpace = useBottomSpace();

  const { conversationId } = params;
  const ourUserId = Number(getProfile()?.userId);

  // The chat as the server knows it. Opened from a notification, there is only a conversation id to start with.
  const [conversation, setConversation] = useState(null);
  const [consultation, setConsultation] = useState(params.consultation || null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [inputText, setInputText] = useState('');
  const [selectedAttachmentUri, setSelectedAttachmentUri] = useState(null);
  const [attaching, setAttaching] = useState(false);
  const [sending, setSending] = useState(false);
  const [closing, setClosing] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState({});
  const [showAiDetailsModal, setShowAiDetailsModal] = useState(false);

  const isVet = conversation ? Number(conversation.vet_id) === ourUserId : getProfile()?.role === 'vet';
  const partnerRole = isVet ? 'farmer' : 'vet';
  let partnerName = params.partnerName || '';
  if (conversation) partnerName = isVet ? conversation.farmer_name : doctorName(conversation.vet_name);
  const partnerPhone = isVet ? conversation?.farmer_phone : conversation?.vet_phone;
  const partnerConsultationMode = conversation?.vet_consultation_mode;
  const attachedAiRecord = useMemo(() => parseRecord(consultation?.ai_record_data), [consultation?.ai_record_data]);
  // The vaccination form opens with the animal of this case
  const vaccinationStart = useMemo(() => ({ animal: caseAnimal(attachedAiRecord) }), [attachedAiRecord]);
  const isOpenForChat = consultation ? isActive(consultation) : conversation?.status === 'active';

  // One call at a time, voice or video: "videoCallVisible" means its screen is open
  const [videoCallVisible, setVideoCallVisible] = useState(false);
  const [isAudioOnly, setIsAudioOnly] = useState(false);
  const [callStatus, setCallStatus] = useState('calling'); // 'calling' | 'connected'
  const videoCallVisibleRef = useRef(false);
  // True while we are the caller and the other phone has not been rung yet
  const mustRingRef = useRef(false);
  const answeredCallRef = useRef(null);

  useEffect(() => {
    videoCallVisibleRef.current = videoCallVisible;
  }, [videoCallVisible]);

  // Prescription States
  const [prescriptionModalVisible, setPrescriptionModalVisible] = useState(false);
  const [diagnosis, setDiagnosis] = useState('');
  const [prescriptionMedicines, setPrescriptionMedicines] = useState([{ name: '', dosage: '', duration: '' }]);
  const [instructions, setInstructions] = useState('');

  // Vaccination States
  const [vaccinationModalVisible, setVaccinationModalVisible] = useState(false);

  // Clinical Resolution States
  const [resolutionModalVisible, setResolutionModalVisible] = useState(false);
  const [selectedOutcome, setSelectedOutcome] = useState(null);
  const [dischargeNotes, setDischargeNotes] = useState('');
  const [followUpDays, setFollowUpDays] = useState('none');
  
  // Post-Consultation Rating States
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [starRating, setStarRating] = useState(0);
  const [farmerReview, setFarmerReview] = useState('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  const socketRef = useRef(null);
  // The latest values, for the socket handlers
  const partnerNameRef = useRef(partnerName);
  partnerNameRef.current = partnerName;
  const consultationIdRef = useRef(null);
  consultationIdRef.current = consultation?.id;

  const addMessage = useCallback((message) => {
    setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
  }, []);

  /** Sends a message and returns whether it was saved. The socket brings it to the other person. */
  const sendMessage = useCallback(async (data) => {
    try {
      addMessage(await consultationRequest('/api/chat/message', 'POST', { conversationId: Number(conversationId), ...data }));
      return true;
    } catch (err) {
      showError(err);
      return false;
    }
  }, [conversationId, addMessage]);

  const {
    callDuration,
    formatCallDuration,
    isMuted,
    isVideoDisabled,
    isFrontCamera,
    isTorchOn,
    isSpeakerOn,
    snapshotNotice,
    remoteUid,
    isRemoteVideoOff,
    isAgoraReady,
    isCameraInMainStage,
    setIsCameraInMainStage,
    handleToggleMute,
    handleToggleSpeaker,
    handleToggleVideo,
    handleToggleCamera,
    handleToggleTorch,
    handleCaptureSnapshot,
    handleEndVideoCall,
    resetCallSession
  } = useAgoraCall({
    conversationId,
    isAudioOnly,
    videoCallVisible,
    setVideoCallVisible,
    callStatus,
    setCallStatus,
    socketRef,
    partnerName,
    // Ring the other phone only once our own side is in the call
    onJoined: () => {
      if (!mustRingRef.current) return;
      mustRingRef.current = false;
      socketRef.current?.emit('call_user', { conversationId: Number(conversationId), isVideo: !isAudioOnly });
    },
    onSnapshot: (imageUrl) => { void sendMessage({ message: `📷 ${t('Video call snapshot')}`, imageUrl }); },
    onCallEndedNotice: (formattedDuration) => {
      void sendMessage({
        message: isAudioOnly
          ? `📞 ${t('Voice call completed.')} (${formattedDuration})`
          : `📹 ${t('Live Video Consultation completed.')} (${formattedDuration})`
      });
    },
    // Where the internet is too weak for a voice call, a normal phone call may still work
    getFallbackButtons: () => (isAudioOnly && partnerPhone ? [
      { text: t('Close'), style: 'cancel' },
      { text: t('Dial phone number'), onPress: dialPartner }
    ] : undefined)
  });

  const loadChat = useCallback(async () => {
    try {
      setLoadError('');
      const data = await consultationRequest('/api/chat/conversation', 'POST', {
        conversationId,
        consultationId: params.consultationId
      });
      setConversation(data);
      setConsultation(data.latest_consultation || null);
      setMessages(await consultationRequest(`/api/chat/messages?conversationId=${data.id}`));
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [conversationId, params.consultationId]);

  // Messages that arrived while the chat was open are read when the user leaves it
  useFocusEffect(useCallback(() => () => {
    consultationRequest(`/api/chat/conversation/${conversationId}/read`, 'POST').catch(() => {});
  }, [conversationId]));

  useEffect(() => {
    void loadChat();

    socketRef.current = createSocket();
    // Also after a reconnect: the server forgets the room when the connection drops
    socketRef.current.on('connect', () => {
      socketRef.current?.emit('join_room', conversationId.toString());
    });

    // Call events for this conversation, sent by the other person
    const onCallEvent = (event, handler) => socketRef.current.on(event, (data) => {
      const sameConversation = String(data?.conversationId) === String(conversationId);
      const fromUs = data?.byUserId && Number(data.byUserId) === Number(getProfile()?.userId);
      if (sameConversation && !fromUs && videoCallVisibleRef.current) handler(data);
    });
    onCallEvent('call_accepted', () => setCallStatus('connected'));
    onCallEvent('call_ended', () => setVideoCallVisible(false));
    onCallEvent('call_rejected', (data) => {
      setVideoCallVisible(false);
      const name = partnerNameRef.current || t('The other participant');
      if (data.reason === 'busy') Alert.alert(t('Busy'), `${name} ${t('is on another call. Please try again later.')}`);
      else Alert.alert(t('Call Declined'), `${name} ${t('is unable to accept the call right now.')}`);
    });

    socketRef.current.on('consultation_updated', (updated) => {
      if (String(updated?.id) !== String(consultationIdRef.current)) return;
      setConsultation((prev) => ({ ...prev, ...updated }));
      if (updated.status === 'completed' && Number(updated.farmer_id) === ourUserId) setRatingModalVisible(true);
    });

    socketRef.current.on('receive_message', addMessage);

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [conversationId]);

  useEffect(() => {
    // Each incoming call has its own value, so it is answered once
    if (!params.autoAcceptCall || answeredCallRef.current === params.autoAcceptCall) return;
    answeredCallRef.current = params.autoAcceptCall;
    mustRingRef.current = false;
    resetCallSession();
    setIsAudioOnly(!!params.incomingAudioCall);
    setCallStatus('connected');
    setVideoCallVisible(true);
    socketRef.current?.emit('accept_call', { conversationId: Number(conversationId) });
  }, [params.autoAcceptCall, params.incomingAudioCall, conversationId, resetCallSession]);

  const dialPartner = () => {
    Linking.openURL(`tel:${partnerPhone}`).catch(() => {
      Alert.alert(t('Error'), t('Could not open phone dialer.'));
    });
  };

  const startCall = (audioOnly) => {
    resetCallSession();
    mustRingRef.current = true;
    setIsAudioOnly(audioOnly);
    setCallStatus('calling');
    setVideoCallVisible(true);
  };

  const handleVideoCall = () => {
    if (!isVet && partnerConsultationMode === 'Chat Only') {
      Alert.alert(
        t('Video Call Unavailable'),
        `${partnerName || t('This veterinarian')} ${t('has set consultation mode to Chat Only. Video calling is disabled.')}`
      );
      return;
    }
    startCall(false);
  };

  const handleSendText = async () => {
    setSending(true);
    const sent = await sendMessage({ message: inputText.trim(), imageUrl: selectedAttachmentUri });
    setSending(false);
    if (!sent) return;
    setInputText('');
    setSelectedAttachmentUri(null);
  };

  const handleAttachmentSelect = async () => {
    try {
      const [file] = await pick({ type: [types.images], allowMultiSelection: false });
      if (!file) return;
      setAttaching(true);
      setSelectedAttachmentUri(await uploadImage(file.uri, file.type || 'image/jpeg'));
    } catch (err) {
      if (!isCancel(err)) Alert.alert(t('Error'), t('Could not attach the photo. Please try again.'));
    } finally {
      setAttaching(false);
    }
  };

  // Prescription Handlers
  const handleMedicineChange = (text, index, field) => {
    const updated = [...prescriptionMedicines];
    updated[index][field] = text;
    setPrescriptionMedicines(updated);
  };

  const handleAddMedicineRow = () => {
    setPrescriptionMedicines([...prescriptionMedicines, { name: '', dosage: '', duration: '' }]);
  };

  const handleRemoveMedicineRow = (index) => {
    if (prescriptionMedicines.length > 1) {
      const updated = prescriptionMedicines.filter((_, i) => i !== index);
      setPrescriptionMedicines(updated);
    }
  };

  const handleSendPrescription = async () => {
    if (!diagnosis.trim() || diagnosis.trim().length < 3) {
      Alert.alert(t('Missing Field'), t('Please enter a clinical diagnosis (at least 3 characters).'));
      return;
    }

    const validMedicines = prescriptionMedicines.filter(m => m.name && m.name.trim() !== '');
    if (validMedicines.length === 0) {
      Alert.alert(t('Missing Field'), t('Please enter at least one medicine with its name.'));
      return;
    }

    const prescriptionPayload = {
      diagnosis: diagnosis.trim(),
      medicines: validMedicines,
      instructions: instructions.trim()
    };

    if (!(await sendMessage({ message: '💊 Prescription Issued', isPrescription: true, prescriptionData: prescriptionPayload }))) return;

    setDiagnosis('');
    setPrescriptionMedicines([{ name: '', dosage: '', duration: '' }]);
    setInstructions('');
    setPrescriptionModalVisible(false);
  };

  const sendVaccination = (vaccinationData) => sendMessage({
    message: '💉 Vaccination Advice', isVaccination: true, vaccinationData
  });

  const handleConfirmResolution = async () => {
    if (!selectedOutcome) {
      Alert.alert(t('Required'), t('Please select a clinical outcome.'));
      return;
    }
    if (dischargeNotes.trim().length < 5) {
      Alert.alert(t('Required'), t('Please enter discharge instructions & recovery advice (minimum 5 characters).'));
      return;
    }
    setClosing(true);
    try {
      const { consultation: closed } = await consultationRequest('/api/chat/conversation/resolve', 'PUT', {
        conversationId,
        consultationId: consultation?.id,
        outcome: selectedOutcome,
        dischargeNotes: dischargeNotes.trim(),
        followUpDays: followUpDays === 'none' ? null : Number(followUpDays)
      });
      setConsultation((prev) => ({ ...prev, ...closed }));
      setResolutionModalVisible(false);
    } catch (err) {
      showError(err);
    } finally {
      setClosing(false);
    }
  };

  const handleRatingSubmit = async () => {
    setRatingSubmitting(true);
    try {
      await consultationRequest(`/api/consultations/${consultation.id}/rating`, 'POST', {
        rating: starRating,
        review: farmerReview.trim()
      });
      setConsultation((prev) => ({ ...prev, rating: starRating }));
      setRatingModalVisible(false);
      Alert.alert(t('Thank You!'), t('Your rating has been saved.'));
    } catch (err) {
      showError(err);
    } finally {
      setRatingSubmitting(false);
    }
  };

  const formOpen = prescriptionModalVisible || vaccinationModalVisible || resolutionModalVisible || ratingModalVisible;

  // The list is drawn from the bottom up, so it opens at the newest message and stays there
  const newestFirst = useMemo(() => [...messages].reverse(), [messages]);

  const openDetails = consultation
    ? () => navigation.navigate('ConsultationDetails', { consultationId: consultation.id })
    : undefined;

  const renderBottom = () => {
    if (isOpenForChat) {
      return (
        <ChatInputBar
          isVet={isVet}
          attachmentUri={selectedAttachmentUri}
          onRemoveAttachment={() => setSelectedAttachmentUri(null)}
          onPrescription={() => setPrescriptionModalVisible(true)}
          onVaccination={() => setVaccinationModalVisible(true)}
          onAttach={handleAttachmentSelect}
          attaching={attaching}
          text={inputText}
          onChangeText={setInputText}
          onSend={handleSendText}
          sending={sending}
        />
      );
    }
    let notice = t('This case is closed.');
    if (isPending(consultation)) notice = isVet ? t('Accept this request to start the chat.') : t('Waiting for the doctor to accept. Chat and calls open after that.');
    const isClosed = consultation?.status === 'completed';
    return (
      <View style={[styles.closedBar, bottomSpace]}>
        <Text style={styles.closedText}>{notice}</Text>
        {isPending(consultation) && isVet && <ActionButton label={t('View request')} onPress={openDetails} />}
        {isClosed && !isVet && (
          <View style={styles.closedActions}>
            <ActionButton
              kind={consultation.rating ? 'primary' : 'secondary'}
              label={t('Request follow-up')}
              style={styles.requestFollowUpBox}
              onPress={() => confirmFollowUp({ ...consultation, vet_name: conversation?.vet_name }, () => navigation.navigate('MyConsultations'))}
            />
            {!consultation.rating && (
              <ActionButton label={t('Rate doctor')} icon="star" style={styles.requestFollowUpBox} onPress={() => setRatingModalVisible(true)} />
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.headerBackground} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityLabel={t('Back')}>
          <DirectionIcon name="arrow-left" size={24} color={colors.headerText} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerPerson} onPress={openDetails} disabled={!openDetails} activeOpacity={0.8}>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>{initialOf(partnerName)}</Text>
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.headerName} numberOfLines={1}>{partnerName}</Text>
            <Text style={styles.headerRole} numberOfLines={1}>
              {isVet ? t('Farmer') : conversation?.vet_specialization || t('Veterinarian')}
            </Text>
          </View>
        </TouchableOpacity>
        {isOpenForChat && (
          <>
            <TouchableOpacity style={styles.headerActionBtn} onPress={() => startCall(true)} accessibilityLabel={t('Voice Call')}>
              <Feather name="phone" size={20} color={colors.headerText} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.headerActionBtn, !isVet && partnerConsultationMode === 'Chat Only' && styles.videoCallButton]}
              onPress={handleVideoCall}
              accessibilityLabel={t('Video call')}
            >
              <Feather name="video" size={20} color={colors.headerText} />
            </TouchableOpacity>
          </>
        )}
      </View>

      {consultation && (
        <TouchableOpacity style={styles.caseBar} onPress={openDetails} activeOpacity={0.8}>
          <Text style={styles.caseReason} numberOfLines={1}>{consultation.reason}</Text>
          {isVet && isActive(consultation) ? (
            <TouchableOpacity
              style={styles.closeCaseButton}
              onPress={() => setResolutionModalVisible(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.closeCaseText}>{t('Close case')}</Text>
            </TouchableOpacity>
          ) : <StatusPill status={consultation.status} />}
        </TouchableOpacity>
      )}

      {loading || loadError ? (
        <View style={styles.chatArea}>
          <ListState loading={loading} error={loadError} onRetry={loadChat} />
        </View>
      ) : (
        <KeyboardPadding style={styles.chatArea} enabled={!formOpen}>
          <FlatList
            inverted
            data={newestFirst}
            renderItem={({ item }) => (
              <ChatMessageItem
                item={item}
                isMe={Number(item.sender_id) === ourUserId}
                imageFailed={!!failedImageIds[item.id]}
                onImageError={(id) => setFailedImageIds((prev) => ({ ...prev, [id]: true }))}
                colors={colors}
                styles={styles}
              />
            )}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.messagesList}
            keyboardShouldPersistTaps="handled"
            ListFooterComponent={(
              <>
                {attachedAiRecord && (
                  <ScanRow record={attachedAiRecord} onPress={() => setShowAiDetailsModal(true)} style={styles.scanRow} />
                )}
                {messages.length === 0 && isOpenForChat && (
                  <ListState
                    title={t('Start the conversation')}
                    text={isVet
                      ? t('Ask the farmer about the animal, or call them.')
                      : t('Describe the problem and add a clear photo of the animal.')}
                  />
                )}
              </>
            )}
            ListHeaderComponent={<CaseResult consultation={consultation} style={styles.caseResult} />}
          />
          {renderBottom()}
        </KeyboardPadding>
      )}

      {/* Prescription Modal */}
      <PrescriptionModal
        visible={prescriptionModalVisible}
        diagnosis={diagnosis}
        setDiagnosis={setDiagnosis}
        prescriptionMedicines={prescriptionMedicines}
        onAddMedicineRow={handleAddMedicineRow}
        onRemoveMedicineRow={handleRemoveMedicineRow}
        onChangeMedicine={handleMedicineChange}
        instructions={instructions}
        setInstructions={setInstructions}
        onSendPrescription={handleSendPrescription}
        onClose={() => setPrescriptionModalVisible(false)}
      />

      <VaccinationForm
        visible={vaccinationModalVisible}
        title={t('Vaccination advice')}
        submitLabel={t('Send to the farmer')}
        animalsPath={`/api/vaccinations/animals?conversationId=${conversationId}`}
        start={vaccinationStart}
        planNextDose
        onSubmit={sendVaccination}
        onClose={() => setVaccinationModalVisible(false)}
      />

      {/* Attached AI Report Modal */}
      <AiScanDetailsModal
        visible={showAiDetailsModal}
        attachedAiRecord={attachedAiRecord}
        onClose={() => setShowAiDetailsModal(false)}
      />

      {/* Live Video Consultation Modal (Agora RTC) */}
      <AudioCallModal
        visible={videoCallVisible && isAudioOnly}
        callStatus={callStatus}
        callDuration={callDuration}
        formatCallDuration={formatCallDuration}
        isPeerPresent={!!remoteUid}
        isMuted={isMuted}
        isSpeakerOn={isSpeakerOn}
        partnerName={partnerName}
        partnerRole={partnerRole}
        onToggleMute={handleToggleMute}
        onToggleSpeaker={handleToggleSpeaker}
        onEndCall={handleEndVideoCall}
      />

      <VideoCallModal
        visible={videoCallVisible && !isAudioOnly}
        callStatus={callStatus}
        callDuration={callDuration}
        formatCallDuration={formatCallDuration}
        isCameraInMainStage={isCameraInMainStage}
        onToggleStageSwap={() => setIsCameraInMainStage(!isCameraInMainStage)}
        isAgoraReady={isAgoraReady}
        remoteUid={remoteUid}
        isRemoteVideoOff={isRemoteVideoOff}
        isVideoDisabled={isVideoDisabled}
        isMuted={isMuted}
        isFrontCamera={isFrontCamera}
        isTorchOn={isTorchOn}
        partnerName={partnerName}
        partnerRole={partnerRole}
        snapshotNotice={snapshotNotice}
        onToggleMute={handleToggleMute}
        onToggleVideo={handleToggleVideo}
        onToggleCamera={handleToggleCamera}
        onCaptureSnapshot={handleCaptureSnapshot}
        onToggleTorch={handleToggleTorch}
        onEndCall={handleEndVideoCall}
      />

      {/* Clinical Case Resolution & Discharge Modal */}
      <ClinicalResolutionModal
        visible={resolutionModalVisible}
        selectedOutcome={selectedOutcome}
        setSelectedOutcome={setSelectedOutcome}
        dischargeNotes={dischargeNotes}
        setDischargeNotes={setDischargeNotes}
        followUpDays={followUpDays}
        setFollowUpDays={setFollowUpDays}
        submitting={closing}
        onConfirmResolution={handleConfirmResolution}
        onClose={() => setResolutionModalVisible(false)}
      />

      {/* Farmer Star Rating & Review Modal */}
      <RatingReviewModal
        visible={ratingModalVisible}
        partnerName={partnerName}
        starRating={starRating}
        setStarRating={setStarRating}
        farmerReview={farmerReview}
        setFarmerReview={setFarmerReview}
        ratingSubmitting={ratingSubmitting}
        onSubmitRating={handleRatingSubmit}
        onClose={() => setRatingModalVisible(false)}
      />
    </View>
  );
}

/** One chat. Opening another conversation, for example from a notification, starts with a clean screen. */
export default function ChatScreen() {
  const { params } = useRoute();
  return <Chat key={String(params?.conversationId)} />;
}
