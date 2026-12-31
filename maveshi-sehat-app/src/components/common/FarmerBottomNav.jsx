import React from 'react';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import BottomNav from './BottomNav';

const TABS = [
  { screen: 'Dashboard', label: 'Home', icon: 'home' },
  { screen: 'AiScan', label: 'AI Scan', icon: 'line-scan', Icon: MaterialCommunityIcons },
  { screen: 'HealthRecords', label: 'Records', icon: 'file-text' },
  { screen: 'CommunityForum', label: 'Forum', icon: 'message-square' },
  { screen: 'Profile', label: 'Profile', icon: 'user' }
];

/** Bottom menu of the farmer screens. `active` is the highlighted tab. */
export default function FarmerBottomNav({ active, params, assistant }) {
  return <BottomNav tabs={TABS} active={active} params={params} assistant={assistant} />;
}
