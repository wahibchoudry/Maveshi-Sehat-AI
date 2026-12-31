import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { View, FlatList, TouchableOpacity, ActivityIndicator, Image, Linking, RefreshControl } from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { getProfile } from '../../utils/profileStore';
import { useTheme } from '../../utils/themeContext';
import { useTranslation } from '../../utils/translate';
import { getStyles } from '../../styles/OrderHistoryScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import ScreenHeader from '../../components/common/ScreenHeader';
import HeaderButton from '../../components/common/HeaderButton';
import FilterTabs from '../../components/common/FilterTabs';
import Pill from '../../components/common/Pill';
import useStyles from '../../hooks/useStyles';
import { getToneStyles, percentWidth } from '../../styles/toneStyles';

const BASE_URL = 'https://maveshi-sehat-api.onrender.com';

const ORDER_TONES = { completed: 'green', delivered: 'green', dispatched: 'green', cancelled: 'red' };

const describePayment = (method, status) => {
  const isOnline = method === 'JazzCash' || method === 'Online';
  if (status === 'paid') return { label: isOnline ? 'JazzCash Paid' : 'Paid (COD)', tone: 'green' };
  if (!isOnline) return { label: 'Cash on Delivery', tone: 'grey' };
  if (status === 'rejected') return { label: 'Payment Rejected', tone: 'red' };
  return { label: 'JazzCash Under Review', tone: 'amber' };
};

export default function OrderHistoryScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const tones = useStyles(getToneStyles);
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();

  const profile = getProfile();
  const userId = route.params?.userId || profile.userId;
  const userPhone = route.params?.phone || profile.phone;

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTab, setSelectedTab] = useState('all'); // 'all', 'active', 'completed'
  const [expandedOrders, setExpandedOrders] = useState({});

  const toggleExpand = (orderId) => {
    setExpandedOrders(prev => ({
      ...prev,
      [orderId]: !prev[orderId]
    }));
  };

  const fetchOrders = useCallback(async (isPullRefresh = false) => {
    if (!isPullRefresh) setLoading(true);
    try {
      const targetUserId = userId || 0;
      const cleanPhone = (userPhone || '').trim();
      const url = `${BASE_URL}/api/pharmacy/orders/user/${targetUserId}?phone=${encodeURIComponent(cleanPhone)}`;
      
      const res = await apiFetch(url);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setOrders(data);
        } else {
          setOrders([]);
        }
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.warn('Error fetching orders:', err);
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId, userPhone, t]);

  useEffect(() => {
    fetchOrders();
    const unsub = navigation.addListener('focus', () => {
      fetchOrders();
    });
    return unsub;
  }, [navigation, fetchOrders]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchOrders(true);
  };

  const activeOrders = useMemo(() => {
    return orders.filter(o => {
      const st = (o.status || '').toLowerCase();
      return st === 'pending' || st === 'processing' || st === 'dispatched';
    });
  }, [orders]);

  const completedOrders = useMemo(() => {
    return orders.filter(o => {
      const st = (o.status || '').toLowerCase();
      return st === 'completed' || st === 'delivered' || st === 'cancelled';
    });
  }, [orders]);

  const displayedOrders = useMemo(() => {
    if (selectedTab === 'active') return activeOrders;
    if (selectedTab === 'completed') return completedOrders;
    return orders;
  }, [selectedTab, activeOrders, completedOrders, orders]);

  // Order Condition / Step Tracker
  const renderConditionTracker = (status) => {
    const st = (status || '').toLowerCase();

    if (st === 'cancelled') {
      return (
        <View style={[styles.trackerContainer, styles.orderCancelledBox]}>
          <View style={styles.orderCancelledRow}>
            <Feather name="x-circle" size={18} color={colors.accentRed} />
            <Text style={styles.orderCancelledText}>
              {t('Order Cancelled')}
            </Text>
          </View>
          <Text style={styles.cancelledNote}>
            {t('This order was cancelled. Contact the pharmacy for any questions.')}
          </Text>
        </View>
      );
    }

    // Progression: 1: Placed, 2: Processing, 3: Dispatched, 4: Delivered
    let currentStep = 1;
    if (st === 'processing') currentStep = 2;
    if (st === 'dispatched') currentStep = 3;
    if (st === 'completed' || st === 'delivered') currentStep = 4;

    const steps = [
      { id: 1, label: t('Placed'), icon: 'shopping-cart' },
      { id: 2, label: t('Confirmed'), icon: 'check' },
      { id: 3, label: t('In Transit'), icon: 'truck' },
      { id: 4, label: t('Delivered'), icon: 'package' }
    ];

    return (
      <View style={styles.trackerContainer}>
        <View style={styles.trackerHeader}>
          <Text style={styles.trackerTitle}>{t('Order Condition')}</Text>
          <Text style={[
            styles.trackerCurrentStatus,
            tones.text[currentStep >= 3 ? 'green' : 'amber']
          ]}>
            {st === 'pending' && t('Waiting for Confirmation')}
            {st === 'processing' && t('Packing at Pharmacy')}
            {st === 'dispatched' && t('On The Way')}
            {(st === 'completed' || st === 'delivered') && t('Delivered & Completed')}
          </Text>
        </View>

        <View style={styles.trackerStepsRow}>
          {/* Progress bar line */}
          <View style={[
            styles.trackerStepLine,
            styles.trackerStepsBox
          ]}>
            <View style={[styles.trackerStepLineBox, percentWidth(((currentStep - 1) / 3) * 100)]} />
          </View>

          {steps.map((step) => {
            const isCompleted = step.id <= currentStep;
            const isCurrent = step.id === currentStep;
            return (
              <View key={step.id} style={styles.trackerStepItem}>
                <View style={[
                  styles.trackerStepNode,
                  (isCompleted ? styles.trackerStepItemBoxOn : styles.trackerStepItemBoxOff)
                ]}>
                  <Feather 
                    name={step.icon} 
                    size={13} 
                    color={isCompleted ? '#FFFFFF' : (colors.textMuted)} 
                  />
                </View>
                <Text style={[
                  styles.trackerStepLabel,
                  isCurrent ? styles.trackerStepItemTextOn : styles.trackerStepItemTextOff,
                  isCompleted && tones.text.green
                ]}>
                  {step.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  // Payment Status Badge
  const renderPaymentBadge = (method, payStatus, tid) => {
    const { label, tone } = describePayment(method, (payStatus || '').toLowerCase());
    return (
      <View style={styles.inlineRow}>
        <Pill label={t(label)} tone={tone} />
        {tid ? (
          <Text style={styles.transactionId}>
            TID: {tid}
          </Text>
        ) : null}
      </View>
    );
  };

  // Order Card Item
  const renderOrderItem = ({ item }) => {
    const isExpanded = Boolean(expandedOrders[item.id]);
    const itemsList = Array.isArray(item.items) ? item.items : [];
    const formattedDate = item.created_at ? new Date(item.created_at).toLocaleDateString() : '';

    return (
      <View style={styles.orderCard}>
        {/* Card Header */}
        <View style={styles.orderCardHeader}>
          <View>
            <Text style={styles.orderIdText}>{item.id}</Text>
            <Text style={styles.orderDateText}>{formattedDate}</Text>
          </View>
          <Pill label={t(item.status || 'Pending')} tone={ORDER_TONES[item.status] || 'amber'} />
        </View>

        {/* Condition Tracker */}
        {renderConditionTracker(item.status)}

        {/* Pharmacy Details Box */}
        {item.pharmacy_name ? (
          <View style={styles.pharmacyInfoBox}>
            <View style={styles.pharmacyDetails}>
              <View style={styles.inlineRow}>
                <Feather name="shield" size={14} color={colors.primary} />
                <Text style={styles.pharmacyName}>{item.pharmacy_name}</Text>
              </View>
              {item.pharmacy_city ? (
                <Text style={styles.pharmacyLocation}>
                  <Feather name="map-pin" size={10} color={colors.textSecondary} /> {item.pharmacy_city}
                </Text>
              ) : null}
            </View>

            {item.pharmacy_phone ? (
              <TouchableOpacity 
                style={styles.callPharmacyBtn}
                onPress={() => Linking.openURL(`tel:${item.pharmacy_phone}`)}
                activeOpacity={0.8}
              >
                <Feather name="phone" size={12} color="#FFFFFF" />
                <Text style={styles.callPharmacyBtnText}>{t('Call')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {/* Ordered Medicines Section */}
        <View style={styles.itemsSection}>
          <TouchableOpacity 
            style={styles.itemsHeader}
            onPress={() => toggleExpand(item.id)}
            activeOpacity={0.7}
          >
            <Text style={styles.itemsSectionTitle}>
              {t('Ordered Medicines')} ({itemsList.length} {itemsList.length === 1 ? t('item') : t('items')})
            </Text>
            <Feather 
              name={isExpanded ? 'chevron-up' : 'chevron-down'} 
              size={16} 
              color={colors.textSecondary} 
            />
          </TouchableOpacity>

          {/* Show first item or all if expanded */}
          {(isExpanded ? itemsList : itemsList.slice(0, 2)).map((med, idx) => (
            <View key={med.id || idx} style={styles.itemRow}>
              {med.image_url ? (
                <Image 
                  source={{ uri: resolveAppImageUrl(med.image_url) }} 
                  style={styles.itemThumb} 
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.itemThumbPlaceholder}>
                  <Feather name="package" size={20} color={colors.textMuted} />
                </View>
              )}
              <View style={styles.itemDetails}>
                <Text style={styles.itemName} numberOfLines={1}>{med.name}</Text>
                <Text style={styles.itemMeta}>
                  {t('Qty')}: {med.quantity} × Rs. {Math.round(med.price || 0)}
                </Text>
              </View>
              <Text style={styles.itemPriceText}>
                Rs. {Math.round((med.quantity || 1) * (med.price || 0))}
              </Text>
            </View>
          ))}

          {!isExpanded && itemsList.length > 2 && (
            <TouchableOpacity 
              onPress={() => toggleExpand(item.id)}
              style={styles.moreItemsTapButton}
            >
              <Text style={styles.moreItemsTapText}>
                + {itemsList.length - 2} {t('more items (tap to view all)')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Card Footer: Payment & Total */}
        <View style={styles.orderFooter}>
          <View style={styles.footerInfoRow}>
            <Text style={styles.footerLabel}>{t('Payment')}</Text>
            {renderPaymentBadge(item.payment_method, item.payment_status, item.transaction_id)}
          </View>

          {item.delivery_address ? (
            <View style={styles.footerInfoRow}>
              <Text style={styles.footerLabel}>{t('Delivery Address')}</Text>
              <Text style={[styles.footerValue, styles.footerInfoText]} numberOfLines={2}>
                {item.delivery_address}
              </Text>
            </View>
          ) : null}

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('Total Amount')}</Text>
            <Text style={styles.totalAmount}>
              Rs. {Math.round(Number.parseFloat(item.total_price) || 0).toLocaleString()}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('My Orders')}
        right={<HeaderButton icon="rotate-cw" label={t('Refresh')} onPress={() => fetchOrders()} />}
      />

      {/* Surface Container */}
      <View style={styles.mainContainer}>
        <FilterTabs
          tabs={[
            { id: 'all', label: t('All Orders'), count: orders.length },
            { id: 'active', label: t('Active'), count: activeOrders.length },
            { id: 'completed', label: t('Completed'), count: completedOrders.length },
          ]}
          value={selectedTab}
          onChange={setSelectedTab}
        />

        {loading && !refreshing ? (
          <View style={styles.loadingYourOrdersBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingYourOrdersText}>
              {t('Loading your orders...')}
            </Text>
          </View>
        ) : (
          <FlatList
            data={displayedOrders}
            keyExtractor={(item) => item.id}
            renderItem={renderOrderItem}
            contentContainerStyle={styles.listContent}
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
                  <Feather name="package" size={40} color={colors.textMuted} />
                </View>
                <Text style={styles.emptyTitle}>
                  {selectedTab === 'active' 
                    ? t('No Active Orders') 
                    : (selectedTab === 'completed' ? t('No Completed Orders') : t('No Orders Yet'))
                  }
                </Text>
                <Text style={styles.emptySubtitle}>
                  {selectedTab === 'active'
                    ? t('You currently have no orders in progress or in transit.')
                    : t('Browse our medicine marketplace to buy authentic livestock medicines, vaccines, and supplements.')
                  }
                </Text>
                <TouchableOpacity 
                  style={styles.shopNowBtn}
                  onPress={() => navigation.navigate('Marketplace')}
                  activeOpacity={0.85}
                >
                  <Feather name="shopping-bag" size={16} color="#FFFFFF" />
                  <Text style={styles.shopNowBtnText}>{t('Browse Marketplace')}</Text>
                </TouchableOpacity>
              </View>
            }
          />
        )}
      </View>
    </View>
  );
}
