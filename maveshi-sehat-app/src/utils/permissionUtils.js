import { PermissionsAndroid, Platform } from 'react-native';

/** Asks for the microphone and, for video calls, the camera. Returns whether all of them are allowed. */
export const requestCallPermissions = async (isAudioOnly) => {
  if (Platform.OS !== 'android') return true;
  const { CAMERA, RECORD_AUDIO } = PermissionsAndroid.PERMISSIONS;
  const needed = isAudioOnly ? [RECORD_AUDIO] : [CAMERA, RECORD_AUDIO];
  try {
    const results = await PermissionsAndroid.requestMultiple(needed);
    return needed.every((permission) => results[permission] === PermissionsAndroid.RESULTS.GRANTED);
  } catch (err) {
    console.warn('Failed to request call permissions:', err);
    return true; // Do not block Agora engine from trying to start
  }
};
