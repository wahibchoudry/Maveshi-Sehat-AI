import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Image } from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getRecords, subscribe, loadRecords } from '../../utils/recordsStore';
import { getProfile, subscribeProfile } from '../../utils/profileStore';
import { t, useTranslation } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/DashboardScreenStyles';
import { fetchUnreadCount, markAllNotificationsAsRead } from '../../services/notificationService';
import { createSocket } from '../../utils/apiClient';
import DirectionIcon from '../../components/common/DirectionIcon';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import StatsRow from '../../components/common/StatsRow';
import HeroCard from '../../components/common/HeroCard';
import HomeHeader from '../../components/common/HomeHeader';
import QuickActions from '../../components/common/QuickActions';

const QUICK_ACTIONS = [
  { screen: 'Vaccination', label: 'Vaccination', icon: 'needle', Icon: MaterialCommunityIcons },
  { screen: 'VeterinariansList', label: 'Veterinarians', icon: 'users' },
  { screen: 'MyConsultations', label: 'Consultations', icon: 'calendar' },
  { screen: 'Marketplace', label: 'Marketplace', icon: 'shopping-bag' },
  { screen: 'OrderHistory', label: 'My Orders', icon: 'package' },
  { screen: 'HealthRecords', label: 'Health Records', icon: 'activity' },
];

// How the state of a scan is shown; anything else keeps its own name on grey
const SCAN_STATUS = {
  pending_vet: { label: 'Pending', style: 'statusWaiting' },
  Active: { label: 'Active', style: 'statusActive' },
  'Under Treatment': { label: 'Under Treatment', style: 'statusWaiting' },
  Healthy: { label: 'Healthy', style: 'statusHealthy' },
  Recovered: { label: 'Recovered', style: 'statusHealthy' },
};
const getScanStatus = (status) => SCAN_STATUS[status] || { label: status, style: 'statusOther' };

export default function DashboardScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  useTranslation(); // Shows the screen again when the language changes
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const params = route.params || {};

  
  const [profile, setProfile] = useState(getProfile());
  const userName = profile.userName || params.userName || 'Farmer';
  const userId = params.userId || profile.userId || null;
  const [stats, setStats] = useState({
    livestock: 0,
    aiScans: 0,
    healthy: null
  });

  const [recentScans, setRecentScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notificationsCount, setNotificationsCount] = useState(0);

  const updateStats = (currentRecords) => {
    const totalScans = currentRecords.length;
    
    
    const uniqueAnimals = new Set(currentRecords.map(r => r.animalId));
    const livestockCount = uniqueAnimals.size;
    
    
    // Scans that no doctor has reviewed yet say nothing about the animal's health
    const reviewed = currentRecords.filter(r => r.status !== 'pending_vet');
    const healthyRecords = reviewed.filter(r => r.status === 'Healthy' || r.status === 'Recovered');
    const healthyPercentage = reviewed.length > 0
      ? Math.round((healthyRecords.length / reviewed.length) * 100)
      : null;
      
    setStats({
      livestock: livestockCount,
      aiScans: totalScans,
      healthy: healthyPercentage
    });

    
    const recent = currentRecords.slice(0, 3).map(rec => ({
      id: rec.id,
      icon: rec.icon,
      name: t(rec.disease, rec.diseaseUrdu),
      time: rec.timeAgo === 'Just now' ? t('Just now') : rec.timeAgo,
      status: rec.status,
      uri: rec.uri
    }));
    setRecentScans(recent);
    setLoading(false);
  };

  useEffect(() => {
    
    loadRecords(userName).then(loadedRecords => {
      updateStats(loadedRecords);
    }).catch(err => {
      console.log('Error loading initial stats:', err);
      updateStats(getRecords());
    });

    
    const unsubscribeRecords = subscribe((updatedRecords) => {
      updateStats(updatedRecords);
    });

    
    const unsubscribeProfile = subscribeProfile((updatedProfile) => {
      setProfile(updatedProfile);
      loadRecords(updatedProfile.userName).then(loadedRecords => {
        updateStats(loadedRecords);
      }).catch(err => console.log('Error loading updated profile stats:', err));
    });

    // Fetch and subscribe to live notification badge count
    if (userId) {
      fetchUnreadCount(userId).then(count => setNotificationsCount(count)).catch((err) => console.error('fetchUnreadCount failed:', err));
    }

    const socket = createSocket();

    socket.on('notification_unread_count', (data) => {
      if (typeof data?.count === 'number') {
        setNotificationsCount(data.count);
      }
    });

    socket.on('new_notification', () => setNotificationsCount(prev => prev + 1));

    const unsubscribeFocus = navigation.addListener('focus', () => {
      if (userId) {
        fetchUnreadCount(userId).then(count => setNotificationsCount(count)).catch((err) => console.error('fetchUnreadCount failed:', err));
      }
    });

    return () => {
      unsubscribeRecords();
      unsubscribeProfile();
      unsubscribeFocus();
      socket.disconnect();
    };
  }, [userName, userId, navigation]);

  const onRefresh = () => {
    setRefreshing(true);
    if (userId) {
      fetchUnreadCount(userId).then(count => setNotificationsCount(count)).catch((err) => console.error('fetchUnreadCount failed:', err));
    }
    loadRecords(userName).then((loaded) => {
      updateStats(loaded);
      setRefreshing(false);
    }).catch(() => {
      updateStats(getRecords());
      setRefreshing(false);
    });
  };

  const handleOpenNotifications = () => {
    setNotificationsCount(0);
    if (userId) {
      markAllNotificationsAsRead(userId).catch(() => {});
    }
    navigation.navigate('Notifications');
  };

  const navParams = { userName, userId };
  const openRecords = () => navigation.navigate('HealthRecords', navParams);

  return (
    <View style={styles.screen}>
      <HomeHeader name={userName} unread={notificationsCount} onOpenNotifications={handleOpenNotifications} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      >
        <HeroCard
          title={t('Scan your animal')}
          subtitle={t('Take a photo to check for disease')}
          icon="line-scan"
          buttonIcon="camera"
          buttonLabel={t('Start Scan')}
          onPress={() => navigation.navigate('AiScan', navParams)}
        />

        <View style={styles.card}>
          <StatsRow
            items={[
              { label: t('Livestock'), value: stats.livestock },
              { label: t('AI Scans'), value: stats.aiScans },
              { label: t('Healthy'), value: stats.healthy === null ? '–' : `${stats.healthy}%` },
            ]}
          />
        </View>

        <QuickActions actions={QUICK_ACTIONS} params={navParams} />

        <TouchableOpacity style={styles.weatherCard} onPress={() => navigation.navigate('HeatAlert', navParams)}>
          <View style={styles.weatherIcon}>
            <Feather name="thermometer" size={22} color={colors.accentAmber} />
          </View>
          <View style={styles.weatherText}>
            <Text style={styles.weatherTitle}>{t('Heat Alert')}</Text>
            <Text style={styles.weatherSubtitle}>{t("See today's heat risk in your area")}</Text>
          </View>
          <DirectionIcon name="chevron-right" size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('Recent AI Scans')}</Text>
            <TouchableOpacity onPress={openRecords}>
              <Text style={styles.viewAll}>{t('View All')}</Text>
            </TouchableOpacity>
          </View>

          {loading && !refreshing ? (
            <View style={styles.placeholder}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : recentScans.length > 0 ? (
            recentScans.map((scan, index) => {
              const status = getScanStatus(scan.status);
              return (
                <TouchableOpacity key={scan.id} style={[styles.scanItem, index > 0 && styles.scanItemDivided]} onPress={openRecords}>
                  <View style={styles.scanThumb}>
                    {scan.uri ? (
                      <Image source={{ uri: scan.uri }} style={styles.scanImage} />
                    ) : (
                      <Feather name={scan.icon} size={20} color={colors.textMuted} />
                    )}
                  </View>
                  <View style={styles.scanDetails}>
                    <Text style={styles.scanName}>{scan.name}</Text>
                    <Text style={styles.scanTime}>{scan.time}</Text>
                  </View>
                  <Text style={[styles.status, styles[status.style]]}>{t(status.label)}</Text>
                </TouchableOpacity>
              );
            })
          ) : (
            <View style={styles.placeholder}>
              <Feather name="camera" size={24} color={colors.textMuted} />
              <Text style={styles.placeholderText}>{t('No recent scans found')}</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <FarmerBottomNav active="Dashboard" params={navParams} assistant />
    </View>
  );
}
