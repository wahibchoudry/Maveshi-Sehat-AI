import React from 'react';
import { View, TouchableOpacity, Modal, StatusBar, ActivityIndicator } from 'react-native';
import { Text } from '../common/Text';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { RtcSurfaceView, RenderModeType } from 'react-native-agora';
import { initialOf } from '../../utils/consultations';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/VideoCallModalStyles';
import useBottomSpace from '../../hooks/useBottomSpace';

export default function VideoCallModal({
  visible,
  callStatus,
  callDuration,
  formatCallDuration,
  isCameraInMainStage,
  onToggleStageSwap,
  isAgoraReady,
  remoteUid,
  isRemoteVideoOff,
  isVideoDisabled,
  isMuted,
  isFrontCamera,
  isTorchOn,
  partnerName,
  partnerRole,
  snapshotNotice,
  onToggleMute,
  onToggleVideo,
  onToggleCamera,
  onCaptureSnapshot,
  onToggleTorch,
  onEndCall
}) {
  const styles = useStyles(getStyles);
  // With our own camera off there is nothing of ours to enlarge
  const isOwnCameraMain = isCameraInMainStage && !isVideoDisabled;
  const showsRemoteVideo = !!remoteUid && !isRemoteVideoOff;
  const bottomSpace = useBottomSpace(0);
  let waitingText = t('Ringing other device...');
  if (callStatus === 'connected') waitingText = remoteUid ? t('Camera is off') : t('Connecting...');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onEndCall}
    >
      <View style={[styles.screen, bottomSpace]}>
        <StatusBar barStyle="light-content" backgroundColor="#0E1513" />

        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={onEndCall}
            style={styles.minimizeButton}
          >
            <Feather name="chevron-down" size={22} color="#FFF" />
          </TouchableOpacity>

          <View style={styles.centered}>
            <View style={styles.statusRow}>
              <View style={[styles.statusDot, callStatus === 'calling' ? styles.amber : styles.green]} />
              <Text style={styles.statusText}>
                {callStatus === 'calling' ? t('Connecting Call...') : t('Live Video')}
              </Text>
            </View>
            <Text style={styles.durationText}>
              {callStatus === 'calling' ? t('Ringing...') : (typeof formatCallDuration === 'function' ? formatCallDuration(callDuration) : `${callDuration}s`)}
            </Text>
          </View>

          <View style={styles.topBarSpacer} />
        </View>

        {/* Snapshot notice */}
        {!!snapshotNotice && (
          <View style={styles.snapshotNotice}>
            <Feather name="camera" size={16} color="#FFF" style={styles.noticeIcon} />
            <Text style={styles.noticeText}>
              {snapshotNotice}
            </Text>
          </View>
        )}

        {/* Video Stream Stage */}
        <View style={styles.stage}>
          {/* Main Stage View */}
          {isOwnCameraMain && isAgoraReady ? (
            <RtcSurfaceView
              key="main-local"
              style={styles.video}
              canvas={{ uid: 0, renderMode: RenderModeType.RenderModeHidden }}
            />
          ) : !isOwnCameraMain && showsRemoteVideo ? (
            <RtcSurfaceView
              key={`main-${remoteUid}`}
              style={styles.video}
              canvas={{ uid: remoteUid, renderMode: RenderModeType.RenderModeHidden }}
            />
          ) : (
            <View style={styles.waiting}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {initialOf(partnerName)}
                </Text>
              </View>
              <Text style={styles.partnerName}>
                {partnerName}
              </Text>
              <Text style={styles.partnerRole}>
                {partnerRole === 'vet' ? t('Veterinarian') : t('Farmer')}
              </Text>
              <View style={styles.waitingPill}>
                {!remoteUid && <ActivityIndicator size="small" color="#F59E0B" style={styles.waitingSpinner} />}
                <Text style={styles.waitingText}>
                  {waitingText}
                </Text>
              </View>
            </View>
          )}

          {/* Picture-in-Picture Floating Preview */}
          <View style={styles.cameraBadge}>
            <View style={styles.cameraBadgeRow}>
              <Feather name="camera" size={12} color="#5CC9A0" style={styles.noticeIcon} />
              <Text style={styles.cameraBadgeText}>
                {isFrontCamera ? t('Front Camera') : t('Rear Camera (Livestock Mode)')}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.9}
            onPress={onToggleStageSwap}
            style={styles.preview}
          >
            {isOwnCameraMain ? (
              showsRemoteVideo ? (
                <RtcSurfaceView
                  key={`small-${remoteUid}`}
                  style={styles.video}
                  zOrderMediaOverlay={true}
                  canvas={{ uid: remoteUid, renderMode: RenderModeType.RenderModeHidden }}
                />
              ) : (
                <View style={styles.previewPartner}>
                  <Text style={styles.previewInitial}>
                    {initialOf(partnerName)}
                  </Text>
                  <Text style={styles.previewName} numberOfLines={1}>
                    {partnerName}
                  </Text>
                  <Text style={styles.previewHint}>{t('Tap to swap')}</Text>
                </View>
              )
            ) : isAgoraReady && !isVideoDisabled ? (
              <RtcSurfaceView
                key="small-local"
                style={styles.video}
                zOrderMediaOverlay={true}
                canvas={{ uid: 0, renderMode: RenderModeType.RenderModeHidden }}
              />
            ) : (
              <View style={styles.previewOff}>
                {isVideoDisabled
                  ? <Feather name="video-off" size={20} color="#FFF" />
                  : <ActivityIndicator size="small" color="#5CC9A0" style={styles.previewSpinner} />}
                {!isVideoDisabled && <Text style={styles.cameraBadgeText}>{t('Starting...')}</Text>}
              </View>
            )}
            {isMuted && (
              <View style={styles.mutedBadge}>
                <Feather name="mic-off" size={11} color="#FFF" />
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Bottom Call Action Controls Bar */}
        <View style={styles.controlBar}>
          <View style={styles.controls}>
            {/* Mute Button */}
            <TouchableOpacity
              onPress={onToggleMute}
              style={styles.centered}
            >
              <View style={[styles.controlCircle, isMuted ? styles.controlRed : styles.controlGrey]}>
                <Feather name={isMuted ? 'mic-off' : 'mic'} size={20} color="#FFF" />
              </View>
              <Text style={styles.controlLabel}>
                {isMuted ? t('Unmute') : t('Mute')}
              </Text>
            </TouchableOpacity>

            {/* Video Toggle Button */}
            <TouchableOpacity
              onPress={onToggleVideo}
              style={styles.centered}
            >
              <View style={[styles.controlCircle, isVideoDisabled ? styles.controlRed : styles.controlGrey]}>
                <Feather name={isVideoDisabled ? 'video-off' : 'video'} size={20} color="#FFF" />
              </View>
              <Text style={styles.controlLabel}>
                {isVideoDisabled ? t('Video On') : t('Video Off')}
              </Text>
            </TouchableOpacity>

            {/* Camera Flip Button */}
            <TouchableOpacity
              onPress={onToggleCamera}
              style={styles.centered}
            >
              <View style={[styles.controlCircle, isFrontCamera ? styles.controlGrey : styles.controlGreen]}>
                <Feather name="refresh-cw" size={20} color="#FFF" />
              </View>
              <Text style={styles.controlLabel}>
                {t('Flip')}
              </Text>
            </TouchableOpacity>

            {/* Snapshot Tool for Clinical Livestock Inspection */}
            <TouchableOpacity
              onPress={onCaptureSnapshot}
              style={styles.centered}
            >
              <View style={styles.snapshotCircle}>
                <Feather name="camera" size={20} color="#FFF" />
              </View>
              <Text style={styles.snapshotLabel}>
                {t('Snapshot')}
              </Text>
            </TouchableOpacity>

            {/* Torch Toggle for Dark Barn Inspection */}
            <TouchableOpacity
              onPress={onToggleTorch}
              disabled={isFrontCamera}
              style={[styles.centered, isFrontCamera ? styles.torchDisabled : styles.torchEnabled]}
            >
              <View style={[styles.controlCircle, isTorchOn ? styles.amber : styles.controlGrey]}>
                <Feather name="zap" size={20} color="#FFF" />
              </View>
              <Text style={[styles.torchLabel, isTorchOn ? styles.torchLabelOn : styles.torchLabelOff]}>
                {isTorchOn ? t('Torch On') : t('Torch Off')}
              </Text>
            </TouchableOpacity>

            {/* End Call Button */}
            <TouchableOpacity
              onPress={onEndCall}
              style={styles.centered}
            >
              <View style={styles.endCallCircle}>
                <MaterialCommunityIcons name="phone-hangup" size={24} color="#FFF" />
              </View>
              <Text style={styles.endCallLabel}>
                {t('End Call')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
