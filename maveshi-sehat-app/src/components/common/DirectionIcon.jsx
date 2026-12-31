import React from 'react';
import { I18nManager } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';

const OPPOSITE = {
  'arrow-left': 'arrow-right',
  'arrow-right': 'arrow-left',
  'chevron-left': 'chevron-right',
  'chevron-right': 'chevron-left'
};

/** An icon that points somewhere (back, forward, send), turned around when the app is in Urdu. */
export default function DirectionIcon({ name, style, ...props }) {
  if (!I18nManager.isRTL) return <Feather name={name} style={style} {...props} />;
  if (OPPOSITE[name]) return <Feather name={OPPOSITE[name]} style={style} {...props} />;
  return <Feather name={name} style={[style, { transform: [{ scaleX: -1 }] }]} {...props} />;
}
