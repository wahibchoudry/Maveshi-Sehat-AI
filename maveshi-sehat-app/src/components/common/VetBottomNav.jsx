import React from 'react';
import BottomNav from './BottomNav';

const TABS = [
  { screen: 'VetDashboard', label: 'Home', icon: 'home' },
  { screen: 'VetConsultations', label: 'Consult', icon: 'message-circle' },
  { screen: 'CommunityForum', label: 'Forum', icon: 'message-square' },
  { screen: 'VetProfile', label: 'Profile', icon: 'user' }
];

/**
 * Bottom menu of the vet screens. `active` is the highlighted tab; pressing it does nothing
 * unless `activeIsLink` is set, for a screen that sits below that tab.
 */
export default function VetBottomNav({ active, activeIsLink, params, assistant }) {
  return <BottomNav tabs={TABS} active={active} activeIsLink={activeIsLink} params={params} assistant={assistant} />;
}
