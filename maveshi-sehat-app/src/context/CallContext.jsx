import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { AppState, View, Modal, NativeModules, TouchableOpacity, Vibration, Animated } from 'react-native';
import { Text } from '../components/common/Text';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile, subscribeProfile } from '../utils/profileStore';
import { initialOf } from '../utils/consultations';
import { t } from '../utils/translate';
import { createSocket } from '../utils/apiClient';
import { getActiveCall } from '../utils/callSession';
import { whenStarted } from '../utils/whenStarted';
import useStyles from '../hooks/useStyles';
import { getStyles } from '../styles/CallContextStyles';

const { CallSupport } = NativeModules;
const RING_MS = 35000;

const CallContext = createContext({
  incomingCall: null,
  acceptCall: () => {},
  declineCall: () => {}
});

export const useCall = () => useContext(CallContext);

export const CallProvider = ({ children, navigationRef }) => {
  const styles = useStyles(getStyles);
  const [incomingCall, setIncomingCall] = useState(null);
  const incomingCallRef = useRef(null);
  const answeredIdRef = useRef(null); // Accepted on the lock screen, so it must not ring again here
  const socketRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Pulse animation for incoming call dialog
  useEffect(() => {
    let pulseLoop;
    if (incomingCall) {
      pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.15,
            duration: 700,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 700,
            useNativeDriver: true,
          }),
        ])
      );
      pulseLoop.start();
    } else {
      pulseAnim.setValue(1);
    }
    return () => {
      if (pulseLoop) pulseLoop.stop();
    };
  }, [incomingCall]);

  useEffect(() => {
    // Initialize global signaling socket
    const socket = createSocket({ transports: ['websocket'] });
    socketRef.current = socket;

    // This socket outlives logins: reconnect it as whoever is signed in
    let socketToken = getProfile().token;
    const unsub = subscribeProfile((p) => {
      if (p.token === socketToken) return;
      socketToken = p.token;
      socket.disconnect();
      if (socketToken) socket.connect();
    });

    socket.on('connect', () => {
      console.log('🔗 Global Call Socket connected:', socket.id);
    });

    // App-wide incoming call listener
    socket.on('incoming_call', (data) => {
      if (!data || Number(data.callerId) === Number(getProfile()?.userId)) return;
      if (String(data.timestamp) === answeredIdRef.current) return;
      const conversationId = String(data.conversationId);
      const ringing = incomingCallRef.current;
      // The same person calling again: the end of their last call can be missed while the phone sleeps
      if (ringing && String(ringing.conversationId) === conversationId && ringing.timestamp !== data.timestamp) stopRinging();
      const busyWith = getActiveCall() || (incomingCallRef.current && String(incomingCallRef.current.conversationId));
      if (busyWith) {
        // The same person again is not a second call
        if (busyWith !== conversationId) {
          socket.emit('reject_call', { conversationId: Number(conversationId), reason: 'busy' });
        } else if (getActiveCall()) {
          // Both people called each other
          socket.emit('accept_call', { conversationId: Number(conversationId) });
        }
        return;
      }

      incomingCallRef.current = data;
      setIncomingCall(data);
      if (AppState.currentState === 'active') {
        ringInApp(data);
      } else {
        const { timestamp, callerName, callerRole, isVideo } = data;
        CallSupport?.showIncomingCall(String(timestamp), conversationId, callerName || '', callerRole || '', isVideo !== false);
      }
      // Normally the caller gives up first. This covers a caller who lost their connection.
      ringTimeoutRef.current = setTimeout(stopRinging, RING_MS + 5000);
    });

    // Answered or declined on another of this user's phones, or the caller hung up
    const onCallOver = (data) => {
      if (String(data?.conversationId) === String(incomingCallRef.current?.conversationId)) stopRinging();
    };
    socket.on('call_accepted', onCallOver);
    socket.on('call_rejected', onCallOver);
    socket.on('call_ended', onCallOver);

    void continueCall();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void continueCall();
    });

    return () => {
      unsub();
      appState.remove();
      stopRinging();
      socket.disconnect();
    };
  }, []);

  const ringInApp = ({ timestamp }) => {
    CallSupport?.stopIncomingCall(String(timestamp)); // Its notification may be ringing already
    CallSupport?.startRingtone();
    try {
      Vibration.vibrate([0, 500, 1000, 500, 1000, 500, 1000], true);
    } catch (e) {}
  };

  /** The app came on screen: connects the call accepted outside it, or takes over the ringing. */
  const continueCall = async () => {
    const answered = await CallSupport?.takeAnsweredCall();
    if (answered) {
      answeredIdRef.current = answered.callId;
      stopRinging();
      whenStarted(navigationRef, () => {
        if (!openCall({ ...answered, timestamp: Number(answered.callId) })) CallSupport.leaveLockScreen();
      });
      return;
    }
    if (incomingCallRef.current) ringInApp(incomingCallRef.current);
  };

  const stopRinging = () => {
    if (incomingCallRef.current) CallSupport?.stopIncomingCall(String(incomingCallRef.current.timestamp));
    incomingCallRef.current = null;
    setIncomingCall(null);
    CallSupport?.stopRingtone();
    try {
      Vibration.cancel();
    } catch (e) {}
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
  };

  /** Returns whether the chat could be opened. */
  const openCall = (call) => {
    const p = getProfile();
    if (!p?.userId || !navigationRef?.isReady?.()) return false;

    // The chat screen joins the call and answers it. If this chat is already open, it is reused.
    navigationRef.navigate({
      name: 'Chat',
      params: {
        conversationId: Number(call.conversationId),
        partnerName: call.callerName,
        partnerRole: call.callerRole,
        userName: p.fullName,
        userRole: call.callerRole === 'vet' ? 'farmer' : 'vet',
        incomingAudioCall: call.isVideo === false,
        autoAcceptCall: call.timestamp || Date.now()
      },
      merge: true,
      pop: true
    });
    return true;
  };

  const handleAccept = () => {
    const call = incomingCallRef.current;
    if (!call) return;
    stopRinging();
    openCall(call);
  };

  const handleDecline = () => {
    const call = incomingCallRef.current;
    if (!call) return;
    stopRinging();
    socketRef.current?.emit('reject_call', { conversationId: Number(call.conversationId), reason: 'declined' });
  };

  const isVoiceCall = incomingCall?.isVideo === false;

  return (
    <CallContext.Provider
      value={{
        incomingCall,
        acceptCall: handleAccept,
        declineCall: handleDecline
      }}
    >
      {children}

      {/* Global High-Priority Incoming Call Modal */}
      <Modal
        visible={!!incomingCall}
        animationType="fade"
        transparent={true}
        statusBarTranslucent
        onRequestClose={() => handleDecline()}
      >
        <View style={styles.overlay}>
          <View style={styles.card}>
            {/* Header / Security Badge */}
            <View style={styles.securityRow}>
              <View style={styles.dotPulse} />
              <Text style={styles.securityText}>{isVoiceCall ? t('Incoming Voice Call') : t('Incoming Live Video Consultation')}</Text>
            </View>

            {/* Caller Avatar with Animated Glow Ring */}
            <Animated.View style={[styles.avatarGlow, { transform: [{ scale: pulseAnim }] }]}>
              <View style={styles.avatarInner}>
                <Text style={styles.avatarInitial}>
                  {initialOf(incomingCall?.callerName)}
                </Text>
              </View>
            </Animated.View>

            {/* Caller Info */}
            <Text style={styles.callerName}>{incomingCall?.callerName || 'Maveshi Sehat User'}</Text>
            <View style={styles.roleBadge}>
              <MaterialCommunityIcons
                name={incomingCall?.callerRole === 'vet' ? 'stethoscope' : 'cow'}
                size={14}
                color="#0B7A57"
                style={styles.roleBadgeIcon}
              />
              <Text style={styles.roleText}>
                {incomingCall?.callerRole === 'vet' ? t('Veterinarian') : t('Farmer')}
              </Text>
            </View>

            <Text style={styles.ringingSubtitle}>
              {isVoiceCall ? t('Ringing...') : t('Ringing... Live livestock inspection requested.')}
            </Text>

            {/* Action Buttons: Accept & Decline */}
            <View style={styles.actionsRow}>
              {/* Decline Button */}
              <TouchableOpacity
                style={[styles.actionBtn, styles.declineBtn]}
                onPress={() => handleDecline()}
                activeOpacity={0.8}
              >
                <Feather name="phone-off" size={24} color="#FFF" />
                <Text style={styles.btnLabel}>{t('Decline')}</Text>
              </TouchableOpacity>

              {/* Accept Button */}
              <TouchableOpacity
                style={[styles.actionBtn, styles.acceptBtn]}
                onPress={handleAccept}
                activeOpacity={0.8}
              >
                <Feather name={isVoiceCall ? 'phone' : 'video'} size={24} color="#FFF" />
                <Text style={styles.btnLabel}>{t('Accept Call')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </CallContext.Provider>
  );
};
