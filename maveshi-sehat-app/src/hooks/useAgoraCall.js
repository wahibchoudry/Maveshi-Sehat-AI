import { useState, useEffect, useRef, useCallback } from 'react';
import { Alert, Linking, NativeModules } from 'react-native';
import {
  createAgoraRtcEngine,
  AudioRoute,
  AudioScenarioType,
  ChannelProfileType,
  ClientRoleType,
  ErrorCodeType,
  RemoteVideoState,
  UserOfflineReasonType,
} from 'react-native-agora';
import { requestCallPermissions } from '../utils/permissionUtils';
import { API_BASE_URL } from '../config';
import { apiFetch } from '../utils/apiClient';
import { t } from '../utils/translate';
import { setActiveCall } from '../utils/callSession';
import { uploadImage } from '../utils/uploadImage';

const { CallSupport } = NativeModules;

const RING_MS = 35000; // the server uses the same time
const JOIN_MS = 20000;
const PEER_MISSING_MS = 25000;

// Agora errors after which the call can never connect
const FATAL_ERRORS = new Set([
  ErrorCodeType.ErrInvalidAppId,
  ErrorCodeType.ErrInvalidChannelName,
  ErrorCodeType.ErrTokenExpired,
  ErrorCodeType.ErrInvalidToken,
  ErrorCodeType.ErrJoinChannelRejected
]);

/** The room name and token for this conversation's call. Only its farmer and vet can get them. */
const fetchCallAccess = async (conversationId) => {
  const response = await apiFetch(`${API_BASE_URL}/api/calls/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId: Number(conversationId) })
  });
  if (!response.ok) throw new Error(`Call token request failed (${response.status})`);
  return response.json();
};

/** Runs a video call, or a voice call when `isAudioOnly` is set. */
export default function useAgoraCall({
  conversationId,
  isAudioOnly,
  videoCallVisible,
  setVideoCallVisible,
  callStatus,
  setCallStatus,
  socketRef,
  partnerName,
  onJoined,
  onSnapshot,
  onCallEndedNotice,
  getFallbackButtons
}) {
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState(false);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [snapshotNotice, setSnapshotNotice] = useState('');
  const [remoteUid, setRemoteUid] = useState(null);
  const [isRemoteVideoOff, setIsRemoteVideoOff] = useState(false);
  const [isAgoraJoined, setIsAgoraJoined] = useState(false);
  const [isAgoraReady, setIsAgoraReady] = useState(false);
  const [isCameraInMainStage, setIsCameraInMainStage] = useState(false);
  const agoraEngineRef = useRef(null);
  // Changes whenever a call ends, so a call that is still being set up can tell it was cancelled
  const callAttemptRef = useRef(0);
  // The latest callbacks, so the call is not restarted when the screen re-renders
  const callbacksRef = useRef({});
  callbacksRef.current = { onJoined, onSnapshot, getFallbackButtons };

  // Format MM:SS call duration
  const formatCallDuration = useCallback((sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  const snapshotTimerRef = useRef(null);
  const showSnapshotNotice = useCallback((text) => {
    clearTimeout(snapshotTimerRef.current);
    setSnapshotNotice(text);
    snapshotTimerRef.current = setTimeout(() => setSnapshotNotice(''), 2800);
  }, []);

  const destroyAgora = useCallback(() => {
    callAttemptRef.current += 1;
    try {
      if (agoraEngineRef.current) {
        agoraEngineRef.current.stopPreview();
        agoraEngineRef.current.leaveChannel();
        agoraEngineRef.current.release();
        agoraEngineRef.current = null;
      }
    } catch (e) {
      console.warn('Error releasing Agora engine:', e);
    }
    setIsAgoraReady(false);
    setIsAgoraJoined(false);
    setRemoteUid(null);
    setIsRemoteVideoOff(false);
  }, []);

  /** Closes the call on both phones and tells the user why. */
  const failCall = useCallback((title, message, buttons) => {
    socketRef.current?.emit('end_call', { conversationId: Number(conversationId), reason: 'failed', duration: 0 });
    setVideoCallVisible(false);
    Alert.alert(title, message, buttons);
  }, [conversationId, setVideoCallVisible, socketRef]);

  const failConnection = useCallback(() => failCall(
    t('Call Failed'),
    t('Could not start the call. Please check your connection and try again.'),
    callbacksRef.current.getFallbackButtons?.()
  ), [failCall]);

  const initAgora = useCallback(async () => {
    callAttemptRef.current += 1;
    const attempt = callAttemptRef.current;
    try {
      const hasPermission = await requestCallPermissions(isAudioOnly);
      if (attempt !== callAttemptRef.current) return;
      if (!hasPermission) {
        failCall(t('Permission Needed'), isAudioOnly
          ? t('Allow the microphone to make voice calls.')
          : t('Allow the camera and microphone to make video calls.'), [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Open Settings'), onPress: () => { void Linking.openSettings(); } }
        ]);
        return;
      }

      let access;
      try {
        access = await fetchCallAccess(conversationId);
      } catch (accessErr) {
        console.warn('Call access error:', accessErr.message);
        if (attempt !== callAttemptRef.current) return;
        failConnection();
        return;
      }
      if (attempt !== callAttemptRef.current) return;

      // Clean up previous instance before creating a new one
      if (agoraEngineRef.current) {
        try {
          agoraEngineRef.current.stopPreview();
          agoraEngineRef.current.leaveChannel();
          agoraEngineRef.current.release();
        } catch (_) {}
        agoraEngineRef.current = null;
      }

      const engine = createAgoraRtcEngine();
      agoraEngineRef.current = engine;
      
      engine.initialize({
        appId: access.appId,
        channelProfile: ChannelProfileType.ChannelProfileLiveBroadcasting,
        // Puts Android in call mode, without which the earpiece cannot be used
        ...(isAudioOnly && { audioScenario: AudioScenarioType.AudioScenarioMeeting }),
      });

      try {
        engine.setChannelProfile(ChannelProfileType.ChannelProfileLiveBroadcasting);
        engine.setClientRole(ClientRoleType.ClientRoleBroadcaster);
      } catch (roleErr) {
        console.warn('Set broadcaster role notice:', roleErr);
      }

      const isCurrent = () => attempt === callAttemptRef.current;
      const onPeerPresent = (rUid) => {
        if (!rUid || !isCurrent()) return;
        setRemoteUid(rUid);
        setCallStatus('connected');
      };

      engine.registerEventHandler({
        onJoinChannelSuccess: () => {
          if (!isCurrent()) return;
          setIsAgoraJoined(true);
          callbacksRef.current.onJoined?.();
        },
        onUserJoined: (connection, rUid) => onPeerPresent(rUid),
        onUserOffline: (connection, rUid, reason) => {
          if (!isCurrent()) return;
          setRemoteUid(null);
          // Hung up. After a lost connection the call stays open for a while, so they can come back.
          if (reason === UserOfflineReasonType.UserOfflineQuit) setVideoCallVisible(false);
        },
        onRemoteVideoStateChanged: (connection, rUid, state) => {
          if (!isCurrent()) return;
          if (state === RemoteVideoState.RemoteVideoStateStopped) setIsRemoteVideoOff(true);
          if (state === RemoteVideoState.RemoteVideoStateStarting || state === RemoteVideoState.RemoteVideoStateDecoding) {
            setIsRemoteVideoOff(false);
            onPeerPresent(rUid);
          }
        },
        // Where the sound really plays, which can differ from what was asked for (headset, no earpiece)
        onAudioRoutingChanged: (routing) => {
          if (!isCurrent()) return;
          setIsSpeakerOn(routing === AudioRoute.RouteSpeakerphone || routing === AudioRoute.RouteLoudspeaker);
        },
        onSnapshotTaken: async (connection, uid, filePath, width, height, errCode) => {
          if (!isCurrent()) return;
          try {
            if (errCode) throw new Error(`Snapshot error ${errCode}`);
            const imageUrl = await uploadImage(`file://${filePath}`);
            callbacksRef.current.onSnapshot?.(imageUrl);
            showSnapshotNotice(t('Snapshot sent to the chat'));
          } catch (err) {
            console.warn('Snapshot error:', err.message);
            showSnapshotNotice(t('Could not take the snapshot'));
          }
        },
        onTokenPrivilegeWillExpire: () => {
          fetchCallAccess(conversationId)
            .then(({ token }) => agoraEngineRef.current?.renewToken(token))
            .catch((err) => console.warn('Call token renewal error:', err.message));
        },
        onError: (errCode, msg) => {
          console.warn('⚠️ Agora RTC Engine event error:', errCode, msg);
          if (isCurrent() && FATAL_ERRORS.has(errCode)) failConnection();
        }
      });

      engine.enableAudio();
      if (!isAudioOnly) {
        engine.enableVideo();
        engine.startPreview();
      }
      try {
        // A voice call starts in the earpiece, like a normal phone call
        engine.setDefaultAudioRouteToSpeakerphone(!isAudioOnly);
        engine.muteLocalAudioStream(false);
        if (!isAudioOnly) engine.muteLocalVideoStream(false);
      } catch (audioErr) {
        console.warn('Speakerphone setup notice:', audioErr);
      }
      setIsAgoraReady(true);

      const ret = engine.joinChannel(access.token, access.channel, 0, {
        clientRoleType: ClientRoleType.ClientRoleBroadcaster,
        publishMicrophoneTrack: true,
        publishCameraTrack: !isAudioOnly,
        autoSubscribeAudio: true,
        autoSubscribeVideo: !isAudioOnly,
      });
      if (ret < 0) throw new Error(`joinChannel returned ${ret}`);
    } catch (err) {
      console.warn('⚠️ Agora RTC init error:', err);
      if (attempt === callAttemptRef.current) failConnection();
    }
  }, [conversationId, isAudioOnly, failCall, failConnection, setCallStatus, setVideoCallVisible, showSnapshotNotice]);

  // Agora lifecycle purely driven by videoCallVisible
  useEffect(() => {
    if (!videoCallVisible) return undefined;
    setActiveCall(conversationId);
    CallSupport?.setKeepScreenOn(!isAudioOnly);
    void initAgora();
    return () => {
      setActiveCall(null);
      CallSupport?.setKeepScreenOn(false);
      CallSupport?.stopCallService();
      CallSupport?.leaveLockScreen();
      destroyAgora();
    };
  }, [videoCallVisible, conversationId, isAudioOnly, initAgora, destroyAgora]);

  // The microphone is allowed by now, which Android requires before this service may start
  useEffect(() => {
    if (!videoCallVisible || !isAgoraJoined) return;
    CallSupport?.startCallService(isAudioOnly ? t('Voice call') : t('Video call'), t('Tap to return to the call'));
  }, [videoCallVisible, isAgoraJoined, isAudioOnly]);

  // With the speaker on, the phone is not at the ear
  useEffect(() => {
    if (!videoCallVisible || !isAudioOnly || isSpeakerOn) return undefined;
    CallSupport?.setScreenOffAtEar(true);
    return () => CallSupport?.setScreenOffAtEar(false);
  }, [videoCallVisible, isAudioOnly, isSpeakerOn]);

  // Our own side did not get into the call
  useEffect(() => {
    if (!videoCallVisible || isAgoraJoined) return undefined;
    const timer = setTimeout(failConnection, JOIN_MS);
    return () => clearTimeout(timer);
  }, [videoCallVisible, isAgoraJoined, failConnection]);

  // Answered, but the other person never appeared or lost their connection
  useEffect(() => {
    if (!videoCallVisible || !isAgoraJoined || callStatus !== 'connected' || remoteUid) return undefined;
    const timer = setTimeout(() => failCall(
      t('Call Ended'),
      t('The connection to the other person was lost.')
    ), PEER_MISSING_MS);
    return () => clearTimeout(timer);
  }, [videoCallVisible, isAgoraJoined, callStatus, remoteUid, failCall]);

  // Outgoing call unanswered timeout (35 seconds)
  useEffect(() => {
    let ringTimeout;
    if (videoCallVisible && isAgoraJoined && callStatus === 'calling') {
      ringTimeout = setTimeout(() => {
        setVideoCallVisible(false);
        socketRef.current?.emit('end_call', { conversationId: Number(conversationId), reason: 'timeout', duration: 0 });
        Alert.alert(
          t('No Answer'),
          `${partnerName || t('The other participant')} ${t('is not answering the call right now. Please try again or leave a message.')}`,
          callbacksRef.current.getFallbackButtons?.()
        );
      }, RING_MS);
    }
    return () => {
      if (ringTimeout) clearTimeout(ringTimeout);
    };
  }, [videoCallVisible, isAgoraJoined, callStatus, conversationId, partnerName, setVideoCallVisible, socketRef]);

  // Call duration counter
  useEffect(() => {
    let durationTimer;
    if (videoCallVisible && callStatus === 'connected' && remoteUid) {
      durationTimer = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (durationTimer) clearInterval(durationTimer);
    };
  }, [videoCallVisible, callStatus, remoteUid]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      try {
        if (agoraEngineRef.current) {
          agoraEngineRef.current.muteLocalAudioStream(nextMuted);
        }
      } catch (e) {}
      return nextMuted;
    });
  }, []);

  const handleToggleSpeaker = useCallback(() => {
    const next = !isSpeakerOn;
    agoraEngineRef.current?.setEnableSpeakerphone(next);
    setIsSpeakerOn(next);
  }, [isSpeakerOn]);

  const handleToggleVideo = useCallback(() => {
    setIsVideoDisabled((prev) => {
      const nextDisabled = !prev;
      try {
        if (agoraEngineRef.current) {
          agoraEngineRef.current.muteLocalVideoStream(nextDisabled);
        }
      } catch (e) {}
      return nextDisabled;
    });
  }, []);

  const handleToggleCamera = useCallback(() => {
    setIsFrontCamera((prev) => !prev);
    setIsTorchOn(false);
    try {
      if (agoraEngineRef.current) {
        agoraEngineRef.current.switchCamera();
      }
    } catch (e) {}
  }, []);

  const handleToggleTorch = useCallback(() => {
    setIsTorchOn((prev) => {
      const nextTorch = !prev;
      try {
        if (agoraEngineRef.current) {
          agoraEngineRef.current.setCameraTorchOn(nextTorch);
        }
      } catch (e) {}
      return nextTorch;
    });
  }, []);

  /** Takes a picture of the other person's video, or of our own camera when they are not showing any. */
  const handleCaptureSnapshot = useCallback(() => {
    const engine = agoraEngineRef.current;
    if (!engine || !CallSupport) return;
    const uid = remoteUid && !isRemoteVideoOff ? remoteUid : 0;
    const result = engine.takeSnapshot(uid, `${CallSupport.snapshotDir}/call-snapshot-${Date.now()}.jpg`);
    showSnapshotNotice(result === 0 ? t('Taking snapshot...') : t('Could not take the snapshot'));
  }, [remoteUid, isRemoteVideoOff, showSnapshotNotice]);

  const handleEndVideoCall = useCallback(() => {
    const finalDuration = callDuration;
    setVideoCallVisible(false);
    socketRef.current?.emit('end_call', { conversationId: Number(conversationId), duration: finalDuration });

    if (finalDuration > 0 && typeof onCallEndedNotice === 'function') {
      onCallEndedNotice(formatCallDuration(finalDuration));
    }
  }, [callDuration, conversationId, formatCallDuration, onCallEndedNotice, setVideoCallVisible, socketRef]);

  const resetCallSession = useCallback(() => {
    setCallDuration(0);
    setIsMuted(false);
    setIsVideoDisabled(false);
    setIsFrontCamera(true);
    setIsTorchOn(false);
    setIsSpeakerOn(false);
    setIsCameraInMainStage(false);
    setRemoteUid(null);
  }, []);

  return {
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
  };
}
