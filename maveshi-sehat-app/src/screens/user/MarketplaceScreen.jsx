import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import { Text } from '../../components/common/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile } from '../../utils/profileStore';
import { useTranslation } from '../../utils/translate';
import { addToCart, clearCart, getCart, getCartCount, subscribeCart } from '../../utils/cartStore';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/MarketplaceScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import ScreenHeader from '../../components/common/ScreenHeader';
import HeaderButton from '../../components/common/HeaderButton';
import SearchBox from '../../components/common/SearchBox';
import FilterTabs from '../../components/common/FilterTabs';

const getStock = ({ stock, min_stock: minStock }) => {
  if (stock <= 0) return { label: 'Out of Stock', style: 'stockOut' };
  if (stock && stock <= (minStock || 10)) return { label: 'Low Stock', style: 'stockLow' };
  return { label: 'In Stock', style: 'stockIn' };
};

export default function MarketplaceScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};

  const profile = getProfile();
  const userName = profile.userName || profile.fullName || params.userName || '';
  const userId = params.userId || profile.userId || null;

  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(params.category || 'All');
  const [cartCount, setCartCount] = useState(getCartCount());
  const [cartItems, setCartItems] = useState(getCart());

  useEffect(() => {
    const unsubscribe = subscribeCart((updatedCart) => {
      setCartCount(getCartCount());
      setCartItems(updatedCart || getCart());
    });
    return () => unsubscribe();
  }, []);

  const fetchMedicines = async () => {
    try {
      const baseUrl = 'https://maveshi-sehat-api.onrender.com';
      const response = await apiFetch(`${baseUrl}/api/medicines`);
      if (!response.ok) throw new Error('Failed to fetch medicines');
      const data = await response.json();
      
      if (Array.isArray(data)) {
        const activeMeds = data.filter(med => med && med.status !== 'inactive');
        setMedicines(activeMeds);
      } else {
        setMedicines([]);
      }
    } catch (error) {
      console.error('Error fetching medicines:', error);
      setMedicines([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchMedicines();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    void fetchMedicines();
  };

  const categories = ['All', 'Medicines', 'Vaccines', 'Supplements', 'Antibiotics'];

  const safeMedicines = Array.isArray(medicines) ? medicines : [];
  const filteredMedicines = safeMedicines.filter(med => {
    if (!med) return false;
    const q = (searchQuery || '').toLowerCase().trim();
    const matchesSearch = !q || 
      (med.name && med.name.toLowerCase().includes(q)) ||
      (med.name_urdu && med.name_urdu.toLowerCase().includes(q)) ||
      (med.manufacturer && med.manufacturer.toLowerCase().includes(q)) ||
      (med.category && med.category.toLowerCase().includes(q));

    let matchesCategory = true;
    const cat = (med.category || '').toLowerCase();
    if (selectedCategory === 'Medicines') {
      matchesCategory = cat !== 'vaccine' && cat !== 'vaccines' && cat !== 'vitamin' && cat !== 'supplements';
    } else if (selectedCategory === 'Vaccines') {
      matchesCategory = cat.includes('vaccin');
    } else if (selectedCategory === 'Supplements') {
      matchesCategory = cat.includes('supplement') || cat.includes('vitamin');
    } else if (selectedCategory === 'Antibiotics') {
      matchesCategory = cat.includes('antibiotic') || (med.dosage_form || '').toLowerCase().includes('injection');
    }

    return matchesSearch && matchesCategory;
  });

  const getItemQuantityInCart = (id) => {
    const match = cartItems.find(item => item.id === id);
    return match ? match.quantity : 0;
  };

  const handleAddToCart = (item) => {
    const result = addToCart(item);
    if (result === 'max_stock') {
      Alert.alert(t('Out of Stock'), t('You already have all available units in your cart.'));
    } else if (result === 'other_pharmacy') {
      Alert.alert(
        t('Start a new cart?'),
        t('Your cart has medicines from another pharmacy. Each order goes to one pharmacy, so adding this will empty your cart first.'),
        [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Empty Cart & Add'), style: 'destructive', onPress: () => { clearCart(); addToCart(item); } }
        ]
      );
    }
  };

  const renderMedicineCard = ({ item }) => {
    const isOutOfStock = item.stock <= 0;
    const quantityInCart = getItemQuantityInCart(item.id);

    const fallbackImg = item.category && item.category.toLowerCase().includes('vaccin')
      ? 'https://images.unsplash.com/photo-1618588507085-c79565432917?auto=format&fit=crop&q=80&w=400'
      : item.category && item.category.toLowerCase().includes('supplement')
      ? 'https://images.unsplash.com/photo-1471864190281-a93a3070b6de?auto=format&fit=crop&q=80&w=400'
      : 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&q=80&w=400';

    const stock = getStock(item);
    let button = { style: null, textStyle: styles.addText, icon: 'shopping-bag', iconColor: '#FFFFFF', label: t('Add to Cart') };
    if (isOutOfStock) {
      button = { style: styles.addButtonDisabled, textStyle: styles.addTextDisabled, label: t('Unavailable') };
    } else if (quantityInCart > 0) {
      button = {
        style: styles.addButtonInCart,
        textStyle: styles.addTextInCart,
        icon: 'check',
        iconColor: colors.primary,
        label: `${t('In Cart')} (${quantityInCart})`,
      };
    }

    return (
      <View style={styles.card}>
        <View>
          <Image source={{ uri: item.image_url ? resolveAppImageUrl(item.image_url) : fallbackImg }} style={styles.image} />
          <View style={item.prescription_required ? styles.prescriptionBadge : styles.otcBadge}>
            <Text style={styles.badgeText}>{item.prescription_required ? 'Rx' : 'OTC'}</Text>
          </View>
          {!!item.dosage_form && (
            <View style={styles.formBadge}>
              <Text style={styles.badgeText}>{item.dosage_form.trim()}</Text>
            </View>
          )}
        </View>

        <View style={styles.details}>
          <Text style={styles.name} numberOfLines={2}>{t(item.name, item.name_urdu || item.name)}</Text>
          <Text style={styles.meta} numberOfLines={1}>{item.strength || item.category || 'Standard'}</Text>
          {!!(item.pharmacy_name || item.manufacturer) && (
            <Text style={styles.meta} numberOfLines={1}>{item.pharmacy_name || item.manufacturer}</Text>
          )}

          <View style={styles.priceBlock}>
            <Text style={styles.price}>Rs. {Math.round(item.price).toLocaleString()}</Text>
            <Text style={[styles.stock, styles[stock.style]]}>{t(stock.label)}</Text>
          </View>

          <TouchableOpacity
            style={[styles.addButton, button.style]}
            onPress={() => handleAddToCart(item)}
            disabled={isOutOfStock}
            activeOpacity={0.8}
          >
            {button.icon && <Feather name={button.icon} size={16} color={button.iconColor} />}
            <Text style={button.textStyle} numberOfLines={1}>{button.label}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderProducts = () => {
    if (loading && !refreshing) {
      return (
        <View style={styles.placeholder}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.placeholderText}>{t('Loading medicines...')}</Text>
        </View>
      );
    }
    if (filteredMedicines.length === 0) {
      return (
        <View style={styles.placeholder}>
          <MaterialCommunityIcons name="pill-off" size={40} color={colors.textMuted} />
          <Text style={styles.placeholderTitle}>{t('No medicines found')}</Text>
          <Text style={styles.placeholderText}>
            {t('Try searching with another keyword or select a different category.')}
          </Text>
        </View>
      );
    }
    return (
      <FlatList
        style={styles.list}
        data={filteredMedicines}
        numColumns={2}
        renderItem={renderMedicineCard}
        keyExtractor={(item) => item.id.toString()}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.listContent}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        showsVerticalScrollIndicator={false}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Marketplace')}
        right={(
          <View style={styles.headerButtons}>
            <HeaderButton icon="package" label={t('My Orders')} onPress={() => navigation.navigate('OrderHistory', { userName, userId })} />
            <HeaderButton icon="shopping-cart" label={t('Shopping Cart')} count={cartCount} onPress={() => navigation.navigate('Cart', { userName, userId })} />
          </View>
        )}
      >
        <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder={t('Search medicines, vaccines, brands...')} />
      </ScreenHeader>

      <FilterTabs tabs={categories.map((id) => ({ id, label: t(id) }))} value={selectedCategory} onChange={setSelectedCategory} />

      <View style={styles.summary}>
        <Feather name="shield" size={14} color={colors.primary} />
        <Text style={styles.summaryText}>{t('100% Genuine Supplies • Verified Pharmacies')}</Text>
        <Text style={styles.summaryCount}>{filteredMedicines.length} {t('Items')}</Text>
      </View>

      {renderProducts()}

      <FarmerBottomNav params={{ userName, userId }} />
    </View>
  );
}
