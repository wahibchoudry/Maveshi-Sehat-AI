import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, FlatList, TouchableOpacity, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile } from '../../utils/profileStore';
import { t } from '../../utils/translate';
import { getForumTimeAgo } from '../../utils/forumHelpers';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/VetNotificationCenterScreenStyles';
import {
  fetchNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  clearAllNotifications,
  handleNotificationPress
} from '../../services/notificationService';
import { createSocket } from '../../utils/apiClient';
import ScreenHeader from '../../components/common/ScreenHeader';
import HeaderButton from '../../components/common/HeaderButton';
import FilterTabs from '../../components/common/FilterTabs';
import Pill from '../../components/common/Pill';
import useStyles from '../../hooks/useStyles';
import { getToneStyles } from '../../styles/toneStyles';


export default function VetNotificationCenterScreen() {
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const tones = useStyles(getToneStyles);
  const navigation = useNavigation();
  const profile = getProfile();
  const userId = profile.userId || null;

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('All');
  const clearedTimestampRef = useRef(0);

  const fetchLiveNotifications = useCallback(async (isPull = false) => {
    if (!userId) {
      setNotifications([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      if (!isPull) setLoading(true);
      const res = await fetchNotifications(userId);
      const rawNotifs = res.notifications || [];
      
      // Filter out any notifications cleared during this session
      const validNotifs = rawNotifs.filter(n => {
        if (!clearedTimestampRef.current) return true;
        const createdMs = new Date(n.created_at).getTime();
        return createdMs > clearedTimestampRef.current;
      });

      setNotifications(validNotifs);

      // Auto-mark notifications as read on screen open
      if (res.unreadCount > 0 || validNotifs.some(n => !n.is_read)) {
        markAllNotificationsAsRead(userId).catch(() => {});
      }
    } catch (e) {
      console.warn('Error fetching live notifications:', e);
      setNotifications([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchLiveNotifications();
  }, [fetchLiveNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchLiveNotifications(true);
  };

  // Realtime Socket listener
  useEffect(() => {
    if (!userId) return;
    const socket = createSocket();

    socket.on('new_notification', (newNotif) => {
      if (newNotif) {
        setNotifications(prev => [newNotif, ...prev]);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [userId]);

  const tabs = [
    { key: 'All', label: 'All' },
    { key: 'Cases', label: 'Cases' },
    { key: 'Alerts', label: 'Alerts' },
    { key: 'Unread', label: 'Unread' }
  ];

  const filteredNotifications = notifications.filter(n => {
    if (activeTab === 'All') return true;
    if (activeTab === 'Unread') return !n.is_read;
    if (activeTab === 'Cases') return n.type === 'consultation' || n.type === 'case';
    if (activeTab === 'Alerts') return n.type === 'heat_alert' || n.type === 'alert' || n.type === 'announcement' || n.type === 'system';
    return true;
  });

  const unreadCount = notifications.filter(n => !n.is_read).length;

  const handleMarkAllRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    await markAllNotificationsAsRead(userId);
  };

  const handleClearAll = () => {
    if (notifications.length === 0) return;
    Alert.alert(
      t('Clear All Notifications') || 'Clear All Notifications',
      t('Are you sure you want to permanently clear all notifications?') || 'Are you sure you want to permanently clear all notifications?',
      [
        { text: t('Cancel') || 'Cancel', style: 'cancel' },
        {
          text: t('Clear All') || 'Clear All',
          style: 'destructive',
          onPress: async () => {
            const listToClear = [...notifications];
            clearedTimestampRef.current = Date.now();
            setNotifications([]);
            // Permanently clear from database with fail-safe fallback
            await clearAllNotifications(userId, listToClear);
          }
        }
      ]
    );
  };

  const handleDismiss = (id) => {
    Alert.alert(
      t('Delete Notification') || 'Delete Notification',
      t('Are you sure you want to remove this notification?') || 'Are you sure you want to remove this notification?',
      [
        { text: t('Cancel') || 'Cancel', style: 'cancel' },
        {
          text: t('Delete') || 'Delete',
          style: 'destructive',
          onPress: async () => {
            setNotifications(prev => prev.filter(n => n.id !== id));
            await deleteNotification(id);
          }
        }
      ]
    );
  };

  const handleToggleRead = async (item) => {
    if (!item.is_read) {
      setNotifications(prev => prev.map(n => n.id === item.id ? { ...n, is_read: true } : n));
      await markNotificationAsRead(item.id);
    }
  };

  const handleActionPress = async (item) => {
    await handleToggleRead(item);
    if (item.data) {
      handleNotificationPress(item.data);
    } else if (item.type === 'consultation' || item.type === 'case') {
      navigation.navigate('VetConsultations');
    } else if (item.type === 'chat') {
      navigation.navigate('Chat', { conversationId: item.data?.conversationId });
    }
  };

  const getTypeConfig = (type) => {
    switch (type) {
      case 'consultation':
      case 'case':
        return {
          icon: 'calendar',
          tone: 'green',
          label: 'Consultation'
        };
      case 'heat_alert':
      case 'alert':
        return {
          icon: 'alert-triangle',
          tone: 'red',
          label: 'Health Alert'
        };
      case 'chat':
        return {
          icon: 'message-circle',
          tone: 'green',
          label: 'Chat Message'
        };
      case 'announcement':
      case 'system':
      default:
        return {
          icon: 'bell',
          tone: 'green',
          label: 'Announcement'
        };
    }
  };

  const renderNotificationCard = ({ item }) => {
    const title = item.title_en || item.title_ur || 'Notification';
    const message = item.message_en || item.message_ur || '';
    const time = getForumTimeAgo(item.created_at);
    const typeConfig = getTypeConfig(item.type);

    return (
      <View
        style={[
          styles.notificationCard,
          !item.is_read && styles.unreadCard
        ]}
      >
        <View style={styles.cardTopRow}>
          <View style={[styles.iconAvatar, tones.soft[typeConfig.tone]]}>
            <Feather
              name={typeConfig.icon}
              size={18}
              color={tones.text[typeConfig.tone].color}
            />
          </View>

          <View style={styles.cardHeader}>
            <View style={styles.titleRow}>
              <Text style={[styles.notificationTitle, !item.is_read && styles.unreadTitle]}>
                {title}
              </Text>
              {!item.is_read && <View style={styles.unreadDot} />}
            </View>
            <View style={styles.metaRow}>
              <Pill label={t(typeConfig.label)} tone={typeConfig.tone} />
              <Text style={styles.timeText}>{time}</Text>
            </View>
          </View>

          <TouchableOpacity 
            style={styles.deleteBtn}
            onPress={() => handleDismiss(item.id)} 
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Feather name="trash-2" size={15} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <Text style={styles.notificationMessage}>{message}</Text>

        <View style={styles.cardFooter}>
          <Text style={styles.readStatusText}>
            {!item.is_read ? `● ${t('New')}` : t('Reviewed')}
          </Text>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleActionPress(item)}
            activeOpacity={0.8}
          >
            <Text style={[styles.actionBtnText, styles.reviewCaseText]}>
              {item.type === 'consultation' || item.type === 'case' ? t('Review Case') : t('View Details')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Notification Center')}
        right={<HeaderButton icon="trash-2" label={t('Clear')} onPress={handleClearAll} disabled={notifications.length === 0} />}
      />

      <FilterTabs tabs={tabs.map(({ key, label }) => ({ id: key, label: t(label) }))} value={activeTab} onChange={setActiveTab} />

      {unreadCount > 0 && (
        <View style={styles.unreadRow}>
          <Text style={styles.unreadText}>{unreadCount} {t('unread')}</Text>
          <TouchableOpacity style={styles.markRead} onPress={handleMarkAllRead}>
            <Text style={styles.markReadText}>{t('Mark all read')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          style={styles.safeAreaScroll}
          data={filteredNotifications}
          renderItem={renderNotificationCard}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <MaterialCommunityIcons name="bell-check-outline" size={48} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>{t('No Notifications')}</Text>
              <Text style={styles.emptyText}>
                {t("You're all caught up! New case requests, consultation messages, and animal health alerts will appear here.")}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
