import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from '../../components/common/Text';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { getProfile, subscribeProfile } from '../../utils/profileStore';
import { t, useTranslation } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/VetDashboardScreenStyles';
import { fetchUnreadCount, markAllNotificationsAsRead } from '../../services/notificationService';
import { createSocket } from '../../utils/apiClient';
import VetBottomNav from '../../components/common/VetBottomNav';
import { CaseRow, ListState } from '../../components/consultation/CaseParts';
import useAccountSides from '../../hooks/useAccountSides';
import useConsultations from '../../hooks/useConsultations';
import useStyles from '../../hooks/useStyles';
import { openCase } from '../../utils/consultations';
import { summariseCases } from '../../utils/vetWork';
import HeroCard from '../../components/common/HeroCard';
import HomeHeader from '../../components/common/HomeHeader';
import QuickActions from '../../components/common/QuickActions';
import StatsRow from '../../components/common/StatsRow';
import VisitRow from '../../components/vet/VisitRow';
import WorkTiles from '../../components/vet/WorkTiles';

const QUICK_ACTIONS = [
  { screen: 'VetPrescriptions', label: 'Prescriptions', icon: 'file-text' },
  { screen: 'VetHealthRecords', label: 'Health Records', icon: 'activity' },
  { screen: 'CommunityForum', label: 'Community Forum', icon: 'users' },
];

const SHOWN = 3; // Cases per list; the rest is behind "View All"

/** Title with "View All" and the first cases of a list. Nothing is shown for an empty list. */
function CaseSection({ title, items, renderItem, onViewAll }) {
  const styles = useStyles(getStyles);
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <TouchableOpacity onPress={onViewAll}>
          <Text style={styles.viewAll}>{t('View All')}</Text>
        </TouchableOpacity>
      </View>
      {items.slice(0, SHOWN).map(renderItem)}
    </View>
  );
}

const requestsTitle = (count) => {
  if (count === 0) return t('No new requests');
  return count === 1 ? t('1 new request') : `${count} ${t('new requests')}`;
};

export default function VetDashboardScreen() {
  useTranslation(); // Shows the screen again when the language changes
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const navigation = useNavigation();
  const params = useRoute().params || {};

  const [profile, setProfile] = useState(getProfile());
  const [unread, setUnread] = useState(0);
  const userName = profile.userName || profile.fullName || params.userName || 'Doctor';
  const userId = profile.userId || params.userId || null;
  const navParams = { userName, userId };

  useAccountSides(); // Leaves this page if the admin removed the vet access
  const { items: cases, loading, refreshing, error, refresh } = useConsultations('vet');
  const work = summariseCases(cases);
  const isReady = !loading && !(error && cases.length === 0);
  const number = (value) => (isReady ? value : '–');

  useEffect(() => subscribeProfile(setProfile), []);

  useFocusEffect(useCallback(() => {
    if (userId) fetchUnreadCount(userId).then(setUnread).catch(() => {});
  }, [userId]));

  useEffect(() => {
    if (!userId) return undefined;
    const socket = createSocket();
    socket.on('notification_unread_count', (data) => {
      if (typeof data?.count === 'number') setUnread(data.count);
    });
    socket.on('new_notification', () => setUnread((count) => count + 1));
    return () => socket.disconnect();
  }, [userId]);

  const openNotifications = () => {
    setUnread(0);
    if (userId) markAllNotificationsAsRead(userId).catch(() => {});
    navigation.navigate('VetNotificationCenter');
  };
  const openCases = (tab) => navigation.navigate('VetConsultations', { ...navParams, tab });
  const openDetails = (item) => navigation.navigate('ConsultationDetails', { consultationId: item.id });

  const hasRequests = work.requests.length > 0;

  return (
    <View style={styles.screen}>
      <HomeHeader name={userName} unread={unread} onOpenNotifications={openNotifications} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}
      >
        <HeroCard
          title={isReady ? requestsTitle(work.requests.length) : t('Consultations')}
          subtitle={hasRequests ? t('Farmers are waiting for your answer') : t('Your cases at a glance')}
          icon="stethoscope"
          buttonIcon={hasRequests ? 'inbox' : 'message-square'}
          buttonLabel={hasRequests ? t('View requests') : t('Open consultations')}
          onPress={() => openCases(hasRequests ? 'requests' : 'active')}
        >
          <View style={styles.stats}>
            <StatsRow
              onGreen
              items={[
                { label: t('Active'), value: number(work.active.length) },
                { label: t('Closed'), value: number(work.closedCount) },
                { label: t('Farmers'), value: number(work.farmerCount) },
                { label: t('Rating'), value: number(work.rating) },
              ]}
            />
          </View>
        </HeroCard>

        <WorkTiles
          tiles={[
            { label: t('Unread messages'), value: number(work.unreadCount), icon: 'message-circle', tone: 'green', onPress: () => openCases('active') },
            { label: t('Farm visits today'), value: number(work.visitsToday), icon: 'map-pin', tone: 'amber', onPress: () => openCases('active') },
            { label: t('Follow-ups this week'), value: number(work.followUpCount), icon: 'refresh-cw', tone: 'grey', onPress: () => openCases('history') },
          ]}
        />

        <QuickActions actions={QUICK_ACTIONS} params={navParams} />

        {(loading || (!isReady && !!error)) && <ListState loading={loading} error={error} onRetry={refresh} />}

        <CaseSection
          title={t('New requests')}
          items={work.requests}
          onViewAll={() => openCases('requests')}
          renderItem={(item) => <CaseRow key={item.id} item={item} role="vet" onPress={() => openDetails(item)} />}
        />
        <CaseSection
          title={t('Upcoming farm visits')}
          items={work.visits}
          onViewAll={() => openCases('active')}
          renderItem={(item) => <VisitRow key={item.id} item={item} onPress={() => openDetails(item)} />}
        />
        <CaseSection
          title={t('Active cases')}
          items={work.otherActive}
          onViewAll={() => openCases('active')}
          renderItem={(item) => <CaseRow key={item.id} item={item} role="vet" onPress={() => openCase(navigation, item, 'vet')} />}
        />
      </ScrollView>

      <VetBottomNav active="VetDashboard" params={navParams} assistant />
    </View>
  );
}
