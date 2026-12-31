import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, TouchableOpacity, FlatList, RefreshControl, Alert, ActivityIndicator } from 'react-native';
import { Text } from '../../components/common/Text';
import DirectionIcon from '../../components/common/DirectionIcon';
import Feather from 'react-native-vector-icons/Feather';
import { getForumTimeAgo } from '../../utils/forumHelpers';
import { useTheme } from '../../utils/themeContext';
import { getProfile } from '../../utils/profileStore';
import { t } from '../../utils/translate';
import { getStyles } from '../../styles/FarmerNotificationCenterScreenStyles';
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
import useStyles from '../../hooks/useStyles';
import { getToneStyles } from '../../styles/toneStyles';


const NOTIFICATION_ICONS = {
  heat_alert: { name: 'alert-triangle', tone: 'red' },
  consultation: { name: 'calendar', tone: 'green' },
  prescription: { name: 'file-text', tone: 'green' },
  vaccination: { name: 'shield', tone: 'green' },
  chat: { name: 'message-circle', tone: 'green' },
  announcement: { name: 'bell', tone: 'green' },
};

export default function FarmerNotificationCenterScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const styles = getStyles(colors, isDark);
  const tones = useStyles(getToneStyles);
  const profile = getProfile();
  const isUrdu = profile.language === 'Urdu';
  const userId = profile.userId || profile.id || null;

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('All');
  const clearedTimestampRef = useRef(0);

  const loadData = useCallback(async () => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const typeFilter = activeTab === 'All' ? 'all' : (
        activeTab === 'Consultations' ? 'consultation' : (
          activeTab === 'Prescriptions' ? 'prescription' : 'alerts'
        )
      );

      const result = await fetchNotifications(userId, typeFilter);
      const raw = result.notifications || [];
      const fetched = raw.filter(n => {
        if (!clearedTimestampRef.current) return true;
        const createdMs = new Date(n.created_at).getTime();
        return createdMs > clearedTimestampRef.current;
      });
      setNotifications(fetched);
      setUnreadCount(0);

      // Auto mark as read on open if any were unread
      if (result.unreadCount > 0 || fetched.some(n => !n.is_read)) {
        markAllNotificationsAsRead(userId).catch(() => {});
      }
    } catch (e) {
      console.warn('Error loading notifications:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId, activeTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time socket listener
  useEffect(() => {
    if (!userId) return;
    const socket = createSocket();

    socket.on('new_notification', (newNotif) => {
      setNotifications(prev => [newNotif, ...prev]);
      setUnreadCount(prev => prev + 1);
    });

    socket.on('notification_unread_count', (data) => {
      if (typeof data?.count === 'number') {
        setUnreadCount(data.count);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [userId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleCardPress = async (item) => {
    if (!item.is_read) {
      await markNotificationAsRead(item.id);
      setNotifications(prev =>
        prev.map(n => n.id === item.id ? { ...n, is_read: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    }

    if (item.type === 'heat_alert' || item.data?.type === 'heat_alert' || item.data?.targetScreen === 'HeatAlert') {
      navigation.navigate('HeatAlert');
      return;
    }

    if (item.data) {
      handleNotificationPress(item.data);
    }
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsAsRead(userId);
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const handleDelete = (id) => {
    Alert.alert(
      t('Delete Notification'),
      t('Are you sure you want to remove this notification?'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            await deleteNotification(id);
            const target = notifications.find(n => n.id === id);
            setNotifications(prev => prev.filter(n => n.id !== id));
            if (target && !target.is_read) {
              setUnreadCount(prev => Math.max(0, prev - 1));
            }
          }
        }
      ]
    );
  };

  const handleClearAll = () => {
    if (notifications.length === 0) return;
    Alert.alert(
      t('Clear All Notifications'),
      t('Are you sure you want to remove all notifications?'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Clear All'),
          style: 'destructive',
          onPress: async () => {
            const listToClear = [...notifications];
            clearedTimestampRef.current = Date.now();
            setNotifications([]);
            setUnreadCount(0);
            await clearAllNotifications(userId, listToClear);
          }
        }
      ]
    );
  };

  const renderNotificationCard = ({ item }) => {
    const iconConfig = NOTIFICATION_ICONS[item.type] || { name: 'info', tone: 'green' };
    const title = isUrdu ? (item.title_ur || item.title_en) : (item.title_en || item.title_ur);
    const message = isUrdu ? (item.message_ur || item.message_en) : (item.message_en || item.message_ur);

    return (
      <TouchableOpacity
        style={[styles.card, !item.is_read && styles.cardUnread]}
        onPress={() => handleCardPress(item)}
        activeOpacity={0.7}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.iconWrapper, tones.soft[iconConfig.tone]]}>
            <Feather name={iconConfig.name} size={18} color={tones.text[iconConfig.tone].color} />
          </View>

          <View style={styles.cardMeta}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.cardTime}>
              {getForumTimeAgo(item.created_at)}
            </Text>
          </View>

          {!item.is_read && <View style={styles.unreadDot} />}
        </View>

        <Text style={styles.cardMessage}>
          {message}
        </Text>

        <View style={styles.cardFooter}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleCardPress(item)}
          >
            <Text style={styles.actionBtnText}>
              {item.type === 'chat'
                ? t('Open Chat')
                : item.type === 'prescription'
                ? t('View Prescription')
                : t('View Details')}
            </Text>
            <DirectionIcon name="arrow-right" size={14} color={colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => handleDelete(item.id)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Feather name="trash-2" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  const tabs = [
    { key: 'All', labelEn: 'All', },
    { key: 'Consultations', labelEn: 'Consultations', },
    { key: 'Prescriptions', labelEn: 'Prescriptions', },
    { key: 'Alerts', labelEn: 'Alerts', }
  ];

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Notification Center')}
        right={<HeaderButton icon="trash-2" label={t('Clear')} onPress={handleClearAll} disabled={notifications.length === 0} />}
      />

      <FilterTabs tabs={tabs.map(({ key, labelEn }) => ({ id: key, label: t(labelEn) }))} value={activeTab} onChange={setActiveTab} />

      {unreadCount > 0 && (
        <View style={styles.unreadRow}>
          <Text style={styles.unreadText}>{unreadCount} {t('unread')}</Text>
          <TouchableOpacity style={styles.markRead} onPress={handleMarkAllRead}>
            <Text style={styles.markReadText}>{t('Mark all read')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderNotificationCard}
          contentContainerStyle={styles.listContainer}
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
                <Feather name="bell-off" size={36} color={colors.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>
                {t('No Notifications')}
              </Text>
              <Text style={styles.emptySubtitle}>
                {t('You will receive updates here when veterinarians respond or prescriptions are issued.')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
