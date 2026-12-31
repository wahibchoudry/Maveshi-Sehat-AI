import React, { useState, useEffect, useMemo } from 'react';
import { View, ScrollView, TouchableOpacity, Alert, Image, Modal, ActivityIndicator, Clipboard } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile, updateProfile } from '../../utils/profileStore';
import { useTranslation } from '../../utils/translate';
import { 
  getCart, getCartTotal, updateQuantity, updatePrices, removeFromCart, clearCart, subscribeCart 
} from '../../utils/cartStore';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/CartScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import PhotoPicker from '../../components/common/PhotoPicker';
import ScreenHeader from '../../components/common/ScreenHeader';
import KeyboardPadding from '../../components/common/KeyboardPadding';
import useBottomSpace from '../../hooks/useBottomSpace';

const PAYMENT_STATUS_LABELS = { paid: 'Paid', pending_verification: 'Under Review' };

export default function CartScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const bottomSpace = useBottomSpace(14, 4);
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();

  const profile = getProfile();
  const [cartItems, setCartItems] = useState(getCart());
  const [subtotal, setSubtotal] = useState(getCartTotal());
  const [paymentMethod, setPaymentMethod] = useState('COD'); // 'COD' or 'Online'
  const [loading, setLoading] = useState(false);

  // Delivery Address State (clean, dynamic user profile)
  const [buyerName, setBuyerName] = useState(profile.deliveryName || profile.userName || profile.fullName || '');
  const [phone, setPhone] = useState(profile.deliveryPhone || profile.phone || '');
  const [streetAddress, setStreetAddress] = useState(profile.deliveryAddress || '');
  const [district, setDistrict] = useState(profile.deliveryDistrict || profile.location || profile.district || '');

  // Address Edit Modal State
  const [isAddressModalVisible, setIsAddressModalVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editStreet, setEditStreet] = useState('');
  const [editDistrict, setEditDistrict] = useState('');

  // Online Payment (JazzCash / EasyPaisa) Sheet & Receipt State
  const [isPaymentModalVisible, setIsPaymentModalVisible] = useState(false);
  const [selectedWallet, setSelectedWallet] = useState('JazzCash'); // 'JazzCash' or 'EasyPaisa'
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [orderProofImage, setOrderProofImage] = useState(null);
  const [orderTransactionId, setOrderTransactionId] = useState('');
  const [orderSenderPhone, setOrderSenderPhone] = useState(profile.phone || '');

  const [prescriptionImage, setPrescriptionImage] = useState(null);

  // Pharmacy Direct Payment & Lock Status State
  const [pharmacyPaymentInfo, setPharmacyPaymentInfo] = useState(null);
  const [pharmacyLoading, setPharmacyLoading] = useState(false);

  const activePayNumber = pharmacyPaymentInfo?.accountNumber || pharmacyPaymentInfo?.phone || '03054758667';
  const activePayTitle = pharmacyPaymentInfo?.accountTitle || pharmacyPaymentInfo?.pharmacyName || 'Pharmacy Official';
  const activePayWallet = pharmacyPaymentInfo?.walletType || 'JazzCash';
  const isStoreLocked = Boolean(pharmacyPaymentInfo?.isLocked);

  const copyPaymentNumber = () => {
    Clipboard.setString(activePayNumber);
    Alert.alert(t('Copied!'), `${activePayWallet} ${t('Number')} ${activePayNumber} ${t('copied to clipboard.')}`);
  };

  // Success Receipt Modal State
  const [isSuccessModalVisible, setIsSuccessModalVisible] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);

  const deliveryCharges = pharmacyPaymentInfo?.deliveryCharges ?? 150;
  const minOrderValue = pharmacyPaymentInfo?.minOrderValue || 0;
  const isStoreClosed = pharmacyPaymentInfo?.canAcceptOrders === false && !isStoreLocked;
  const hasPrescriptionItems = cartItems.some(item => item.prescriptionRequired);
  const mustAttachPrescription = hasPrescriptionItems && pharmacyPaymentInfo?.prescriptionRequired === true;
  const total = subtotal > 0 ? subtotal + deliveryCharges : 0;

  useEffect(() => {
    const unsubscribe = subscribeCart((updatedCart) => {
      setCartItems(updatedCart);
      setSubtotal(getCartTotal());
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const primaryPharmacyId = cartItems[0]?.pharmacyId;
    if (!primaryPharmacyId) {
      setPharmacyPaymentInfo(null);
      return;
    }

    const fetchPharmacyPayment = async () => {
      try {
        setPharmacyLoading(true);
        const res = await apiFetch(`https://maveshi-sehat-api.onrender.com/api/pharmacy/${primaryPharmacyId}/payment-info`);
        if (res.ok) {
          const data = await res.json();
          setPharmacyPaymentInfo(data);
        }
      } catch (err) {
        console.warn('Failed to load pharmacy payment info:', err);
      } finally {
        setPharmacyLoading(false);
      }
    };

    void fetchPharmacyPayment();
  }, [cartItems]);

  const handleIncrement = (item) => {
    if (item.quantity >= item.stock) {
      Alert.alert(t('Out of Stock'), t('You already have all available units in your cart.'));
      return;
    }
    updateQuantity(item.id, item.quantity + 1);
  };

  const handleDecrement = (item) => {
    if (item.quantity > 1) {
      updateQuantity(item.id, item.quantity - 1);
    }
  };

  const handleRemoveItem = (item) => {
    Alert.alert(
      t('Remove Item'),
      `${t('Are you sure you want to remove')} ${item.name} ${t('from your cart?')}`,
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Remove'),
          style: 'destructive',
          onPress: () => removeFromCart(item.id)
        }
      ]
    );
  };

  // Open Address Edit Modal
  const handleOpenAddressModal = () => {
    setEditName(buyerName);
    setEditPhone(phone);
    setEditStreet(streetAddress);
    setEditDistrict(district);
    setIsAddressModalVisible(true);
  };

  // Save Address
  const handleSaveAddress = () => {
    if (!editName.trim() || editName.trim().length < 3) {
      Alert.alert(t('Validation Error'), t('Please enter recipient full name (minimum 3 characters)'));
      return;
    }
    const cleanPhone = editPhone.trim().replace(/[\s\-]/g, '');
    const pkPhoneRegex = /^(03\d{9}|\+923\d{9})$/;
    if (!pkPhoneRegex.test(cleanPhone)) {
      Alert.alert(t('Validation Error'), t('Please enter a valid Pakistani mobile number (e.g. 03001234567)'));
      return;
    }
    if (!editStreet.trim() || editStreet.trim().length < 5) {
      Alert.alert(t('Validation Error'), t('Please enter delivery address / street / village (minimum 5 characters)'));
      return;
    }

    setBuyerName(editName.trim());
    setPhone(cleanPhone);
    setStreetAddress(editStreet.trim());
    setDistrict(editDistrict.trim() || 'Lahore');

    // Remembered for the next order. The account's own name and phone are changed in Profile.
    updateProfile({
      deliveryName: editName.trim(),
      deliveryPhone: cleanPhone,
      deliveryAddress: editStreet.trim(),
      deliveryDistrict: editDistrict.trim() || district
    });

    setIsAddressModalVisible(false);
  };

  // Main Checkout Button Press
  const handleCheckoutPress = () => {
    if (cartItems.length === 0) {
      Alert.alert(t('Empty Cart'), t('Please add medicines to place an order.'));
      return;
    }

    if (isStoreLocked) {
      Alert.alert(
        t('Pharmacy Store Paused'),
        `${pharmacyPaymentInfo?.pharmacyName || t('This pharmacy')} ${t('is temporarily paused due to platform commission settlement. Orders cannot be placed at this time.')}`
      );
      return;
    }

    if (isStoreClosed) {
      Alert.alert(t('Store Closed'), t('This pharmacy has paused online orders. Please try again later.'));
      return;
    }

    if (subtotal < minOrderValue) {
      Alert.alert(t('Minimum Order'), `${t('The minimum order for this pharmacy is Rs.')} ${minOrderValue}`);
      return;
    }

    if (mustAttachPrescription && !prescriptionImage) {
      Alert.alert(t('Prescription Required'), t("Please attach a photo of the vet's prescription to order this medicine."));
      return;
    }

    // Require complete address
    if (!streetAddress.trim()) {
      Alert.alert(
        t('Address Required'),
        t('Please enter your complete delivery street address / village to proceed with the order.'),
        [
          { text: t('Add Address'), onPress: handleOpenAddressModal }
        ]
      );
      return;
    }

    if (paymentMethod === 'Online') {
      // Open Pakistani Mobile Wallet payment sheet
      setIsPaymentModalVisible(true);
    } else {
      // Place COD Order directly
      void submitOrder({
        method: 'COD',
        transactionId: null
      });
    }
  };

  // Process Online Mobile Wallet (JazzCash / EasyPaisa) with Payment Proof Upload
  const handleAuthorizeOnlinePayment = async () => {
    const cleanSenderPhone = (orderSenderPhone || phone || '').trim().replace(/[\s\-]/g, '');
    const pkPhoneRegex = /^(03\d{9}|\+923\d{9})$/;
    if (!pkPhoneRegex.test(cleanSenderPhone)) {
      Alert.alert(t('Invalid Phone'), t('Please enter a valid Pakistani sender phone number (e.g. 03001234567)'));
      return;
    }
    if (!orderTransactionId || !orderTransactionId.trim()) {
      Alert.alert(t('TID Required'), t('Please enter the JazzCash Transaction ID (TID) from the confirmation SMS.'));
      return;
    }
    if (!orderProofImage) {
      Alert.alert(t('Proof Required'), t('Please attach a screenshot or photo of your JazzCash payment receipt.'));
      return;
    }

    setIsProcessingPayment(true);

    try {
      const placed = await submitOrder({
        method: selectedWallet,
        transactionId: orderTransactionId.trim(),
        senderPhone: cleanSenderPhone,
        paymentProofBase64: orderProofImage.base64
      });

      // Keep the receipt details if the order was refused, so they can be sent again
      setIsPaymentModalVisible(false);
      if (!placed) return;
      setOrderProofImage(null);
      setOrderTransactionId('');
    } catch (err) {
      Alert.alert(t('Payment Submission Failed'), t(err.message || 'Could not submit payment proof'));
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Submit Order to Backend. Returns whether it was placed.
  const submitOrder = async ({ method, transactionId, senderPhone, paymentProofBase64 }) => {
    try {
      setLoading(true);
      const baseUrl = 'https://maveshi-sehat-api.onrender.com';
      const primaryPharmacyId = cartItems[0].pharmacyId;

      const fullDeliveryAddress = `${streetAddress}${district ? `, ${district}` : ''}`;

      const orderPayload = {
        userId: profile?.userId || (route.params && route.params.userId) || null,
        buyerName: buyerName,
        pharmacyId: primaryPharmacyId,
        totalPrice: total,
        paymentMethod: method,
        transactionId: transactionId,
        senderPhone: senderPhone || phone,
        paymentProofBase64: paymentProofBase64 || null,
        prescriptionBase64: (hasPrescriptionItems && prescriptionImage?.base64) || null,
        deliveryAddress: fullDeliveryAddress,
        phone: phone,
        items: cartItems.map(item => ({
          medicineId: item.id,
          quantity: item.quantity
        }))
      };

      const response = await apiFetch(`${baseUrl}/api/pharmacy/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
      });

      const data = await response.json();
      if (!response.ok) {
        if (data.code === 'PRICE_CHANGED') updatePrices(data.prices);
        throw new Error(data.error || 'Failed to place order');
      }

      // Store completed order info and show receipt modal
      setCompletedOrder({
        id: data.id,
        total: Number(data.total_price),
        paymentMethod: method,
        paymentStatus: data.payment_status,
        transactionId: transactionId,
        deliveryAddress: fullDeliveryAddress,
        phone: phone,
        itemsCount: cartItems.length
      });

      setIsSuccessModalVisible(true);
      setPrescriptionImage(null);
      clearCart();
      return true;
    } catch (error) {
      console.error('Error placing order:', error);
      Alert.alert(t('Order Error'), error.message ? t(error.message) : t('Failed to place order. Check connection.'));
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleFinishAndNavigate = () => {
    setIsSuccessModalVisible(false);
    navigation.navigate('Dashboard');
  };

  const renderCartItem = (item) => {
    return (
      <View key={item.id} style={styles.itemCard}>
        <View style={styles.itemImgBox}>
          {item.image_url ? (
            <Image source={{ uri: resolveAppImageUrl(item.image_url) }} style={styles.itemImg} />
          ) : (
            <Image 
              source={{ 
                uri: item.category && item.category.toLowerCase() === 'vaccine' 
                  ? 'https://images.unsplash.com/photo-1618588507085-c79565432917?auto=format&fit=crop&q=80&w=200' 
                  : 'https://images.unsplash.com/photo-1585435557343-3b092031a831?auto=format&fit=crop&q=80&w=200' 
              }} 
              style={styles.itemImg} 
            />
          )}
        </View>

        <View style={styles.itemDetails}>
          <Text style={styles.itemNameText} numberOfLines={1}>{t(item.name, item.nameUrdu || item.name)}</Text>
          {item.strength ? (
            <View style={styles.itemStrengthBadge}>
              <Text style={styles.itemStrengthText}>{item.strength}</Text>
            </View>
          ) : null}
          <Text style={styles.itemPriceText}>Rs. {Math.round(item.price * item.quantity)}</Text>
        </View>

        <View style={styles.itemControls}>
          <View style={styles.counterRow}>
            <TouchableOpacity 
              style={styles.counterBtn} 
              onPress={() => handleDecrement(item)}
              activeOpacity={0.7}
            >
              <Feather name="minus" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
            
            <Text style={styles.counterVal}>{item.quantity}</Text>
            
            <TouchableOpacity 
              style={styles.counterBtn} 
              onPress={() => handleIncrement(item)}
              activeOpacity={0.7}
            >
              <Feather name="plus" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity 
            style={styles.deleteBtn}
            onPress={() => handleRemoveItem(item)}
            activeOpacity={0.7}
          >
            <Feather name="trash-2" size={15} color={colors.accentRed} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Shopping Cart')}
        right={cartItems.length > 0 && <Text style={styles.itemCount}>{t('Items')}: {cartItems.length}</Text>}
      />

      <View style={styles.mainContainer}>
        <ScrollView 
          contentContainerStyle={styles.scrollContainer} 
          showsVerticalScrollIndicator={false}
          bounces={true}
        >
          {cartItems.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Feather name="shopping-bag" size={42} color={colors.primary} />
              </View>
              <Text style={styles.emptyText}>{t('Your cart is empty')}</Text>
              <Text style={styles.emptySubtext}>
                {t('Explore veterinary medicines, supplements, and vaccines in the marketplace.')}
              </Text>
              <TouchableOpacity 
                style={styles.shopNowBtn}
                onPress={() => navigation.navigate('Marketplace')}
                activeOpacity={0.8}
              >
                <Text style={styles.shopNowBtnText}>{t('Browse Medicines')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* Pharmacy Store & Fulfillment Info Card */}
              {pharmacyPaymentInfo && (
                <View style={[styles.storeBanner, isStoreLocked ? styles.storeBannerPaused : styles.storeBannerActive]}>
                  <View style={styles.storeBannerContent}>
                    <MaterialCommunityIcons 
                      name={isStoreLocked ? "store-off" : "storefront"} 
                      size={20} 
                      color={isStoreLocked ? colors.accentRed : colors.primary} 
                      style={styles.mainContainerIcon}
                    />
                    <View style={styles.storeTemporarilyPausedBox}>
                      <Text style={[styles.storeName, isStoreLocked ? styles.storeNamePaused : styles.storeNameActive]}>
                        {pharmacyPaymentInfo.pharmacyName}
                      </Text>
                      <Text style={[styles.storeTemporarilyPausedText, isStoreLocked ? styles.storeTemporarilyPausedTextOn : styles.storeTemporarilyPausedTextOff]}>
                        {isStoreLocked 
                          ? t('Store temporarily paused for commission settlement') 
                          : t('Responsible for order fulfillment & delivery')}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.pausedBox, isStoreLocked ? styles.pausedBoxOn : styles.pausedBoxOff]}>
                    <Text style={[styles.pausedText, isStoreLocked ? styles.pausedTextOn : styles.pausedTextOff]}>
                      {isStoreLocked || isStoreClosed ? t('Paused') : t('Active')}
                    </Text>
                  </View>
                </View>
              )}

              {/* Cart Items List */}
              <View style={styles.itemsWrapper}>
                {cartItems.map((item) => renderCartItem(item))}
              </View>

              {pharmacyPaymentInfo?.deliveryNote ? (
                <View style={styles.cardContainer}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardHeaderLeft}>
                      <Feather name="info" size={16} color={colors.primary} />
                      <Text style={styles.cardHeaderTitle}>{t('Note from the pharmacy')}</Text>
                    </View>
                  </View>
                  <Text style={styles.addressText}>{pharmacyPaymentInfo.deliveryNote}</Text>
                </View>
              ) : null}

              {hasPrescriptionItems && (
                <View style={styles.cardContainer}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardHeaderLeft}>
                      <Feather name="file-plus" size={16} color={colors.primary} />
                      <Text style={styles.cardHeaderTitle}>
                        {t('Prescription')} {mustAttachPrescription ? '*' : `(${t('Optional')})`}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.addressEmptyText, styles.cartWarningText]}>
                    {t("Your cart has prescription-only medicine. Attach a photo of the vet's prescription.")}
                  </Text>
                  <PhotoPicker photo={prescriptionImage} onChange={setPrescriptionImage} disabled={loading} />
                </View>
              )}

              {/* Delivery Address Card */}
              <View style={styles.cardContainer}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <Feather name="map-pin" size={16} color={colors.primary} />
                    <Text style={styles.cardHeaderTitle}>{t('Delivery Address')}</Text>
                  </View>
                  <TouchableOpacity 
                    style={styles.changeAddressChip}
                    onPress={handleOpenAddressModal}
                    activeOpacity={0.7}
                  >
                    <Feather name="edit-2" size={12} color={colors.primary} />
                    <Text style={styles.changeAddressChipText}>{streetAddress ? t('Change') : t('Add')}</Text>
                  </TouchableOpacity>
                </View>

                {streetAddress ? (
                  <View style={styles.addressBody}>
                    <View style={styles.addressRow}>
                      <View style={styles.addressIconBox}>
                        <Feather name="user" size={14} color={colors.primary} />
                      </View>
                      <View style={styles.addressInfo}>
                        <Text style={styles.buyerNameText}>{buyerName}</Text>
                        <Text style={styles.phoneText}>{phone}</Text>
                      </View>
                    </View>

                    <View style={styles.addressRow}>
                      <View style={styles.addressIconBox}>
                        <Feather name="navigation" size={14} color={colors.primary} />
                      </View>
                      <View style={styles.addressInfo}>
                        <Text style={styles.addressText}>
                          {streetAddress}{district ? `, ${district}` : ''}
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={styles.addressEmptyNotice}>
                    <Text style={styles.addressEmptyText}>
                      {t('Recipient:')} <Text style={styles.recipientName}>{buyerName}</Text> ({phone})
                    </Text>
                    <Text style={styles.addressEmptyText}>
                      {t('Please specify your street address or village to ensure timely delivery.')}
                    </Text>
                    <TouchableOpacity 
                      style={styles.addAddressBtn}
                      onPress={handleOpenAddressModal}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.addAddressBtnText}>{t('+ Enter Delivery Address')}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Order Summary Card */}
              <View style={styles.cardContainer}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <Feather name="file-text" size={16} color={colors.primary} />
                    <Text style={styles.cardHeaderTitle}>{t('Order Summary')}</Text>
                  </View>
                </View>

                <View style={styles.summaryTable}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>{t('Items Subtotal')}</Text>
                    <Text style={styles.summaryValue}>Rs. {Math.round(subtotal)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <View style={styles.deliveryChargesRow}>
                      <Text style={styles.summaryLabel}>{t('Delivery Charges')}</Text>
                      <View style={styles.deliveryFreeBadge}>
                        <Text style={styles.deliveryFreeText}>{t('Standard')}</Text>
                      </View>
                    </View>
                    <Text style={styles.summaryValue}>Rs. {deliveryCharges}</Text>
                  </View>
                  
                  <View style={styles.divider} />

                  <View style={styles.summaryRowTotal}>
                    <Text style={styles.totalLabel}>{t('Grand Total')}</Text>
                    <Text style={styles.totalValue}>Rs. {Math.round(total)}</Text>
                  </View>
                </View>
              </View>

              {/* Payment Method Card */}
              <View style={styles.cardContainer}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <Feather name="credit-card" size={16} color={colors.primary} />
                    <Text style={styles.cardHeaderTitle}>{t('Payment Method')}</Text>
                  </View>
                </View>

                <View style={styles.paymentOptions}>
                  {/* Cash on Delivery */}
                  <TouchableOpacity 
                    style={[styles.paymentCard, paymentMethod === 'COD' && styles.paymentCardSelected]}
                    onPress={() => setPaymentMethod('COD')}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.paymentIconCircle, paymentMethod === 'COD' && styles.paymentIconCircleSelected]}>
                      <MaterialCommunityIcons 
                        name="cash-multiple" 
                        size={22} 
                        color={paymentMethod === 'COD' ? colors.primary : colors.textSecondary} 
                      />
                    </View>
                    <View style={styles.paymentInfo}>
                      <Text style={styles.paymentName}>{t('Cash on Delivery')}</Text>
                      <Text style={styles.paymentDesc}>{t('Pay in cash upon doorstep delivery to your farm')}</Text>
                    </View>
                    <View style={[styles.radioDotOuter, paymentMethod === 'COD' && styles.radioDotOuterSelected]}>
                      {paymentMethod === 'COD' && <View style={styles.radioDotInner} />}
                    </View>
                  </TouchableOpacity>

                  {/* JazzCash / EasyPaisa Online */}
                  <TouchableOpacity 
                    style={[styles.paymentCard, paymentMethod === 'Online' && styles.paymentCardSelected]}
                    onPress={() => setPaymentMethod('Online')}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.paymentIconCircle, paymentMethod === 'Online' && styles.paymentIconCircleSelected]}>
                      <MaterialCommunityIcons 
                        name="cellphone-check" 
                        size={22} 
                        color={paymentMethod === 'Online' ? colors.primary : colors.textSecondary} 
                      />
                    </View>
                    <View style={styles.paymentInfo}>
                      <View style={styles.paymentHeaderLine}>
                        <Text style={styles.paymentName}>{t('JazzCash / EasyPaisa')}</Text>
                        <View style={styles.instantBadge}>
                          <Text style={styles.instantBadgeText}>{t('Instant')}</Text>
                        </View>
                      </View>
                      <Text style={styles.paymentDesc}>{t('Pay securely online via your mobile wallet account')}</Text>
                    </View>
                    <View style={[styles.radioDotOuter, paymentMethod === 'Online' && styles.radioDotOuterSelected]}>
                      {paymentMethod === 'Online' && <View style={styles.radioDotInner} />}
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </ScrollView>

        {/* Sticky Fixed Bottom Checkout Action Bar */}
        {cartItems.length > 0 && (
          <View style={[styles.bottomBarContainer, bottomSpace]}>
            <View style={styles.bottomBarContent}>
              <View style={styles.bottomTotalBlock}>
                <Text style={styles.bottomTotalLabel}>{t('Total Payable')}</Text>
                <Text style={styles.bottomTotalValue}>Rs. {Math.round(total)}</Text>
              </View>

              <TouchableOpacity 
                style={[styles.checkoutBtn, loading && styles.checkoutBtnDisabled]}
                onPress={handleCheckoutPress}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Feather 
                      name={paymentMethod === 'Online' ? 'shield' : 'check-circle'} 
                      size={18} 
                      color="#FFFFFF" 
                    />
                    <Text style={styles.checkoutBtnText}>
                      {paymentMethod === 'Online' ? t('Pay Online') : t('Place Order')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* Address Edit / Entry Modal */}
      <Modal
        visible={isAddressModalVisible}
        transparent={true}
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setIsAddressModalVisible(false)}
      >
        <KeyboardPadding style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Delivery Address')}</Text>
              <TouchableOpacity onPress={() => setIsAddressModalVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Feather name="x" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              {t('Enter your accurate farm or residence address for medicine delivery.')}
            </Text>

            <Text style={styles.modalFieldLabel}>{t('Recipient Full Name')}</Text>
            <TextInput
              style={styles.modalInput}
              value={editName}
              onChangeText={setEditName}
              placeholder={t('Enter full name')}
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.modalFieldLabel}>{t('Contact Phone Number')}</Text>
            <TextInput
              style={styles.modalInput}
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="03XXXXXXXXX"
              keyboardType="phone-pad"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.modalFieldLabel}>{t('Delivery Address / Village / Street')}</Text>
            <TextInput
              style={[styles.modalInput, styles.modalInputMulti]}
              value={editStreet}
              onChangeText={setEditStreet}
              placeholder={t('e.g. House # 14, Street 5, Near Main Market')}
              placeholderTextColor={colors.textMuted}
              multiline={true}
              numberOfLines={3}
            />

            <Text style={styles.modalFieldLabel}>{t('Tehsil / City / District')}</Text>
            <TextInput
              style={styles.modalInput}
              value={editDistrict}
              onChangeText={setEditDistrict}
              placeholder={t('e.g. Depalpur, Okara / Lahore')}
              placeholderTextColor={colors.textMuted}
            />

            <View style={styles.modalBtnRow}>
              <TouchableOpacity 
                style={styles.modalBtnSecondary}
                onPress={() => setIsAddressModalVisible(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.modalBtnSecondaryText}>{t('Cancel')}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.modalBtnPrimary}
                onPress={handleSaveAddress}
                activeOpacity={0.8}
              >
                <Text style={styles.modalBtnPrimaryText}>{t('Save Address')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardPadding>
      </Modal>

      {/* Online Mobile Wallet Payment Sheet (JazzCash & EasyPaisa) */}
      <Modal
        visible={isPaymentModalVisible}
        transparent={true}
        statusBarTranslucent
        animationType="slide"
        onRequestClose={() => !isProcessingPayment && setIsPaymentModalVisible(false)}
      >
        <KeyboardPadding style={styles.modalOverlay}>
          <View style={styles.payModalCard}>
            <View style={styles.payModalHeader}>
              <View style={styles.payModalTitleRow}>
                <Feather name="shield" size={20} color={colors.primary} />
                <Text style={styles.payModalTitle}>{t('JazzCash Payment Checkout')}</Text>
              </View>
              {!isProcessingPayment && (
                <TouchableOpacity onPress={() => setIsPaymentModalVisible(false)}>
                  <Feather name="x" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.payModalCardScroll}>
              {/* Payable Amount Banner */}
              <View style={styles.payAmountBanner}>
                <Text style={styles.payAmountLabel}>{t('Amount Payable')}</Text>
                <Text style={styles.payAmountValue}>Rs. {Math.round(total)}</Text>
              </View>

              {/* Wallet Transfer Details Box */}
              <View style={styles.payModalCardBox}>
                <View style={styles.pharmacyNameRow}>
                  <Text style={styles.pharmacyNameText}>{t('Pharmacy Name')}:</Text>
                  <Text style={styles.officialPharmacyText}>{pharmacyPaymentInfo?.pharmacyName || t('Official Pharmacy')}</Text>
                </View>
                <View style={styles.pharmacyNameRow}>
                  <Text style={styles.pharmacyNameText}>{t('Account Title')}:</Text>
                  <Text style={styles.officialPharmacyText}>{activePayTitle}</Text>
                </View>
                <View style={styles.pharmacyNameRow}>
                  <Text style={styles.pharmacyNameText}>{t(activePayWallet)} {t('Number')}:</Text>
                  <TouchableOpacity onPress={copyPaymentNumber} style={styles.deliveryChargesRow}>
                    <Text style={styles.payModalCardText}>
                      {activePayNumber}
                    </Text>
                    <Feather name="copy" size={14} color={colors.primary} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.transferRsText}>
                  {t('Transfer Rs.')} {Math.round(total)} {t('directly to the pharmacy account above. The pharmacy is responsible for verifying your payment and managing delivery.')}
                </Text>
              </View>

              {/* Sender Phone Input */}
              <Text style={styles.modalFieldLabel}>
                {t('Sender JazzCash Phone Number')} *
              </Text>
              <TextInput
                style={styles.modalInput}
                value={orderSenderPhone}
                onChangeText={setOrderSenderPhone}
                placeholder="03XXXXXXXXX"
                keyboardType="phone-pad"
                maxLength={11}
                placeholderTextColor={colors.textMuted}
                editable={!isProcessingPayment}
              />

              {/* TID Input */}
              <Text style={styles.modalFieldLabel}>
                {t('Transaction ID (TID)')} *
              </Text>
              <TextInput
                style={styles.modalInput}
                value={orderTransactionId}
                onChangeText={setOrderTransactionId}
                placeholder="01847583920"
                placeholderTextColor={colors.textMuted}
                editable={!isProcessingPayment}
              />

              {/* Proof Image Upload */}
              <Text style={styles.modalFieldLabel}>
                {t('Payment Receipt Screenshot')} *
              </Text>

              <PhotoPicker
                photo={orderProofImage}
                onChange={setOrderProofImage}
                galleryLabel={t('Gallery Receipt')}
                disabled={isProcessingPayment}
              />

              {/* Authorize & Submit Order Button */}
              <TouchableOpacity
                style={[
                  styles.paySubmitBtn,
                  styles.submitOrderWithButton,
                  isProcessingPayment && styles.buttonBusy
                ]}
                onPress={handleAuthorizeOnlinePayment}
                disabled={isProcessingPayment}
                activeOpacity={0.85}
              >
                {isProcessingPayment ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Feather name="check-circle" size={18} color="#FFFFFF" />
                    <Text style={styles.paySubmitBtnText}>
                      {t('Submit Order with Payment Proof')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardPadding>
      </Modal>

      {/* Order & Payment Success Receipt Modal */}
      <Modal
        visible={isSuccessModalVisible}
        transparent={true}
        statusBarTranslucent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.receiptCard}>
            <View style={styles.receiptCheckCircle}>
              <Feather name="check" size={38} color={colors.primary} />
            </View>
            <Text style={styles.receiptTitle}>
              {completedOrder?.paymentStatus === 'pending_verification'
                ? t('Order Placed - Payment Under Review')
                : (completedOrder?.paymentMethod === 'COD' 
                  ? t('Order Placed Successfully!') 
                  : t('Payment & Order Confirmed!'))
              }
            </Text>
            <Text style={styles.receiptSubtitle}>
              {completedOrder?.paymentStatus === 'pending_verification'
                ? t('Your JazzCash payment proof has been submitted. The pharmacy and admin will verify the receipt and dispatch your medicines.')
                : t('Your medicine order has been sent to the pharmacy for packaging and dispatch.')
              }
            </Text>

            <View style={styles.receiptBox}>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptRowLabel}>{t('Order ID')}</Text>
                <Text style={styles.receiptRowValue}>{completedOrder?.id}</Text>
              </View>

              {completedOrder?.transactionId ? (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptRowLabel}>{t('Transaction ID')}</Text>
                  <Text style={styles.receiptTidValue}>{completedOrder.transactionId}</Text>
                </View>
              ) : null}

              <View style={styles.receiptRow}>
                <Text style={styles.receiptRowLabel}>{t('Payment Method')}</Text>
                <Text style={styles.receiptRowValue}>{completedOrder?.paymentMethod === 'COD' ? t('Cash on Delivery') : t(completedOrder?.paymentMethod)}</Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptRowLabel}>{t('Payment Status')}</Text>
                <Text style={[
                  styles.receiptRowValue, 
                  completedOrder?.paymentStatus === 'paid' ? styles.receiptPaid : styles.receiptUnpaid
                ]}>
                  {t(PAYMENT_STATUS_LABELS[completedOrder?.paymentStatus] || 'Unpaid')}
                </Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptRowLabel}>{t('Total Amount')}</Text>
                <Text style={[styles.receiptRowValue, styles.receiptMethod]}>
                  Rs. {Math.round(completedOrder?.total || 0)}
                </Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptRowLabel}>{t('Deliver To')}</Text>
                <Text style={[styles.receiptRowValue, styles.receiptAddress]} numberOfLines={2}>
                  {completedOrder?.deliveryAddress}
                </Text>
              </View>
            </View>

            <TouchableOpacity 
              style={[styles.receiptDoneBtn, styles.trackMyOrdersButton]}
              onPress={() => {
                setIsSuccessModalVisible(false);
                navigation.navigate('OrderHistory', { userId: profile?.userId, phone: phone });
              }}
              activeOpacity={0.85}
            >
              <Feather name="package" size={16} color="#FFF" style={styles.receiptDoneBtnIcon} />
              <Text style={styles.receiptDoneBtnText}>{t('Track My Orders')}</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.receiptDoneBtn, styles.backToDashboardButton]}
              onPress={handleFinishAndNavigate}
              activeOpacity={0.85}
            >
              <Text style={[styles.receiptDoneBtnText, styles.backToDashboardText]}>{t('Back to Dashboard')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
