import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
  RefreshControl,
} from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import DirectionIcon from '../../components/common/DirectionIcon';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile, subscribeProfile } from '../../utils/profileStore';
import { t, subscribeTranslation } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/HeatAlertScreenStyles';
import { detectPlace, fetchWeather, findPlaces } from '../../utils/weather';
import { ListState } from '../../components/consultation/CaseParts';
import ScreenHeader from '../../components/common/ScreenHeader';
import HeaderButton from '../../components/common/HeaderButton';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import Pill from '../../components/common/Pill';
import useStyles from '../../hooks/useStyles';
import { getToneStyles, percentWidth } from '../../styles/toneStyles';
import KeyboardPadding from '../../components/common/KeyboardPadding';

// Major livestock dairy hubs in Pakistan for quick tap
const QUICK_DISTRICTS = [
  'Lahore',
  'Sahiwal',
  'Okara',
  'Faisalabad',
  'Multan',
  'Kasur',
  'Gujranwala',
  'Sargodha',
  'Jhang',
  'Bahawalpur',
  'Rawalpindi',
  'Karachi',
  'Peshawar',
];

const getAdvisoryText = (level) => {
  if (level === 'none') {
    return 'Cattle & buffaloes are comfortable. Maintain standard fresh water and routine feeding.';
  }
  if (level === 'moderate') {
    return 'Mild heat stress detected. Milk yield may drop by 10%. Ensure continuous shed ventilation and clean cold drinking water.';
  }
  if (level === 'severe') {
    return 'Severe heat stress! Turn on misting fans/sprinklers every 15 mins, shift 60% of feed to night hours, and add electrolytes.';
  }
  return 'CRITICAL DANGER: High risk of heatstroke and mortality! Continuous cooling required. Douse cattle with cold water immediately and call a vet.';
};

export default function HeatAlertScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const tones = useStyles(getToneStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};
  const [profile, setProfile] = useState(getProfile());
  const userId = params.userId || profile.userId || null;
  const userName = profile.userName || profile.fullName || params.userName || '';
  const [, setLangTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [weather, setWeather] = useState(null); // Null when there is none
  const [hourlyTab, setHourlyTab] = useState('temp'); // 'temp' | 'thi' | 'pop' | 'wind'

  const [currentLocation, setCurrentLocation] = useState(null); // Null until one is found
  const [isLocationModalVisible, setIsLocationModalVisible] = useState(false);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    const unsubProfile = subscribeProfile((updatedProfile) => {
      setProfile(updatedProfile);
    });
    const unsubTrans = subscribeTranslation(() => {
      setLangTick((prev) => prev + 1);
    });
    return () => {
      unsubProfile();
      unsubTrans();
    };
  }, []);

  useEffect(() => {
    requestAndDetectLocation().catch((err) => console.error('requestAndDetectLocation failed:', err));
  }, []);

  const showWeather = async (location) => {
    setCurrentLocation(location);
    setLoading(true);
    try {
      setWeather(await fetchWeather(location));
    } catch (err) {
      console.log('Weather is not available:', err.message);
      setWeather(null);
    }
    setLoading(false);
  };

  const selectPlace = ({ name, province, lat, lng }) => showWeather({
    name: province ? `${name}, ${province}` : name, lat, lng, isDetected: false,
  });

  const showCity = async (name) => {
    setLoading(true);
    try {
      const [place] = await findPlaces(name.split(',')[0], 1);
      if (place) {
        await selectPlace(place);
        return;
      }
    } catch (err) {
      console.log('Place search failed:', err.message);
    }
    setCurrentLocation({ name });
    setWeather(null);
    setLoading(false);
  };

  const requestAndDetectLocation = async () => {
    setIsDetectingLocation(true);
    setLoading(true);
    const detected = await detectPlace().catch((err) => console.log('Location detection failed:', err.message));
    await (detected ? showWeather(detected) : showCity(profile.location || 'Lahore'));
    setIsDetectingLocation(false);
    setIsLocationModalVisible(false);
  };

  const handleSearchCity = async (text) => {
    setSearchQuery(text);
    if (text.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    try {
      setSearchResults(await findPlaces(text, 5));
    } catch (err) {
      console.log('Search error:', err.message);
    } finally {
      setSearchLoading(false);
    }
  };

  const selectDistrict = (place) => {
    setIsLocationModalVisible(false);
    setSearchQuery('');
    setSearchResults([]);
    void selectPlace(place);
  };

  const selectQuickCity = (cityName) => {
    setIsLocationModalVisible(false);
    void showCity(cityName);
  };

  /** Loads the same place again, which has no coordinates if it could not be looked up. */
  const reload = () => (currentLocation.lat ? showWeather(currentLocation) : showCity(currentLocation.name));

  const onRefresh = async () => {
    if (!currentLocation) return;
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const { current: currentWeather, hourly: hourlyForecast, daily: dailyForecast } = weather || {};

  // Language helpers
  const lang = profile.language || 'English';
  const isUrdu = lang === 'Urdu';

  const stressRaw = currentWeather ? currentWeather.status.label : '';
  const advisoryRaw = currentWeather ? getAdvisoryText(currentWeather.status.level) : '';
  const isSevereOrWorse = currentWeather && (currentWeather.status.level === 'severe' || currentWeather.status.level === 'deadly');

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Livestock Heat Stress & Weather')}
        right={<HeaderButton icon="crosshair" label={t('Current Detected Farm Location')} onPress={requestAndDetectLocation} busy={isDetectingLocation} />}
      />

      <ScrollView
        style={styles.safeAreaScroll}
        contentContainerStyle={styles.scrollContent} 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
      >
        {/* Active Location Banner */}
        <TouchableOpacity
          style={styles.locationBanner}
          onPress={() => setIsLocationModalVisible(true)}
          activeOpacity={0.8}
        >
          <View style={styles.locationBannerLeft}>
            <View style={styles.locationIconWrap}>
              <MaterialCommunityIcons name="map-marker-radius" size={22} color={colors.primary} />
            </View>
            <View style={styles.currentDetectedFarmBox}>
              <Text style={styles.locationBannerLabel}>
                {currentLocation?.isDetected
                  ? t('Current Detected Farm Location')
                  : t('Selected Farm Location')}
              </Text>
              <Text style={styles.locationBannerValue} numberOfLines={1}>
                {currentLocation?.name || t('Detecting Location...')}
              </Text>
            </View>
          </View>
          <View style={styles.changeLocBtn}>
            <Feather name="edit-3" size={13} color={colors.primary} />
            <Text style={styles.changeLocBtnText}>{t('Change')}</Text>
          </View>
        </TouchableOpacity>

        {/* High Risk Urgent Heat Warning Banner */}
        {isSevereOrWorse && (
          <View style={styles.urgentBanner}>
            <View style={styles.urgentBannerTop}>
              <Feather name="alert-triangle" size={20} color={colors.accentRed} />
              <Text style={styles.urgentBannerTitle}>
                {`${t('CRITICAL HEAT STRESS ALERT')} (THI ${currentWeather.thi})`}
              </Text>
            </View>
            <Text style={styles.urgentBannerDesc}>
              {t('Extreme heat stress detected in your area! High risk of dairy drop and heat exhaustion. Turn on sprinklers and ventilation immediately.')}
            </Text>
            <TouchableOpacity 
              style={styles.urgentVetBtn}
              onPress={() => navigation.navigate('VeterinariansList', { userName, userId })}
            >
              <Feather name="phone-call" size={14} color="#FFF" />
              <Text style={styles.urgentVetBtnText}>{t('Contact Emergency Vet')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>
              {t('Analyzing real-time meteorological conditions & bovine THI...')}
            </Text>
          </View>
        ) : !weather ? (
          <ListState error="The weather is not available right now. Check your internet connection and try again." onRetry={reload} />
        ) : (
          <>
            {/* Main THI Gauge Card */}
            <View style={styles.mainCard}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <Text style={styles.cardTitle}>{t('Current Livestock THI Index')}</Text>
                  <Text style={styles.cardSubtitle}>
                    {`${t('Air Temp')}: ${currentWeather.temp}° · ${t('Highest')}: ${currentWeather.todayHigh}° · ${t('Lowest')}: ${currentWeather.todayLow}°`}
                  </Text>
                </View>

                {/* Status Badge */}
                <Pill label={t(stressRaw)} tone={currentWeather.status.tone} />
              </View>

              {/* Gauge Circle */}
              <View style={styles.gaugeContainer}>
                <View style={[styles.gaugeCircle, tones.border[currentWeather.status.tone]]}>
                  <Text style={[styles.gaugeValue, tones.text[currentWeather.status.tone]]}>
                    {currentWeather.thi}
                  </Text>
                  <Text style={styles.gaugeLabel}>{t('THI SCORE')}</Text>
                </View>
              </View>

              {/* Description */}
              <View style={styles.gaugeDescWrap}>
                <Text style={[styles.gaugeDescEn, isUrdu && styles.gaugeDescUr]}>
                  {`${t('THI index measures combined heat and humidity stress for cattle & buffaloes.')} ${t('Current status')}: ${t(stressRaw)}`}
                </Text>
              </View>

              {/* 3 Metrics Row */}
              <View style={styles.metricsRow}>
                <View style={styles.metricBox}>
                  <View style={[styles.metricIconBg, styles.metricIconHeat]}>
                    <Feather name="thermometer" size={16} color={colors.accentRed} />
                  </View>
                  <Text style={styles.metricValue}>{currentWeather.temp}°C</Text>
                  <Text style={styles.metricLabel}>{t('Temperature')}</Text>
                </View>

                <View style={styles.metricBox}>
                  <View style={[styles.metricIconBg, styles.metricIconHumidity]}>
                    <Feather name="droplet" size={16} color={colors.primary} />
                  </View>
                  <Text style={styles.metricValue}>{currentWeather.humidity}%</Text>
                  <Text style={styles.metricLabel}>{t('Humidity')}</Text>
                </View>

                <View style={styles.metricBox}>
                  <View style={[styles.metricIconBg, styles.metricIconWind]}>
                    <Feather name="wind" size={16} color={colors.primary} />
                  </View>
                  <Text style={styles.metricValue}>{currentWeather.wind} {t('km/h')}</Text>
                  <Text style={styles.metricLabel}>{t('Wind Speed')}</Text>
                </View>
              </View>
            </View>

            {/* 24-Hour Hourly Conditions & THI Carousel */}
            {hourlyForecast.length > 0 && (
              <View style={styles.hourlyCard}>
                <View style={styles.hourlyTopRow}>
                  <Text style={styles.hourlyTitle}>{t('24-Hour Hourly Forecast')}</Text>
                  <Text style={styles.hourlySub}>{t('Next 24 hours')}</Text>
                </View>

                {/* Segmented Filter Tabs */}
                <View style={styles.hourlyTabs}>
                  {[
                    { id: 'temp', label: t('Temp (°C)') },
                    { id: 'thi', label: t('THI Stress') },
                    { id: 'pop', label: t('Rain (%)') },
                    { id: 'wind', label: t('Wind (km/h)') }
                  ].map(({ id, label }) => (
                    <TouchableOpacity
                      key={id}
                      style={[styles.hourlyTabBtn, hourlyTab === id && styles.hourlyTabBtnActive]}
                      onPress={() => setHourlyTab(id)}
                    >
                      <Text style={[styles.hourlyTabText, hourlyTab === id && styles.hourlyTabTextActive]}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Horizontal Scroll */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hourlyScrollList}>
                  {hourlyForecast.map((item, idx) => (
                    <View key={idx} style={[styles.hourlyItem, idx === 0 && styles.hourlyItemActive]}>
                      <Text style={styles.hourlyItemTime}>{t(item.label)}</Text>
                      
                      <View style={styles.hourlyItemIcon}>
                        {hourlyTab === 'temp' ? (
                          item.isNight ? (
                            <Feather name="moon" size={16} color={colors.textMuted} />
                          ) : (
                            <Feather name="sun" size={16} color={colors.accentAmber} />
                          )
                        ) : hourlyTab === 'thi' ? (
                          <MaterialCommunityIcons name="heart-pulse" size={16} color={tones.text[item.tone].color} />
                        ) : hourlyTab === 'pop' ? (
                          <Feather name="cloud-rain" size={16} color={colors.primary} />
                        ) : (
                          <Feather name="wind" size={16} color={colors.textSecondary} />
                        )}
                      </View>

                      <Text style={styles.hourlyItemVal}>
                        {hourlyTab === 'temp' && `${item.temp}°`}
                        {hourlyTab === 'thi' && `${item.thi}`}
                        {hourlyTab === 'pop' && `${item.pop}%`}
                        {hourlyTab === 'wind' && `${item.windSpeed}`}
                      </Text>

                      {/* THI Warning indicator dot */}
                      <View style={[styles.hourlyThiDot, tones.bar[item.tone]]} />
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* 7-to-10 Day Forecast Card with Visual Range Bars */}
            {dailyForecast.length > 0 && (
              <View style={styles.forecastCard}>
                <View style={styles.forecastHeaderRow}>
                  <Text style={styles.forecastTitle}>{t('10-Day Livestock Weather Forecast')}</Text>
                  <Text style={styles.forecastSubtitle}>{currentLocation.name}</Text>
                </View>

                {dailyForecast.map((item, idx) => (
                  <View key={idx} style={styles.forecastRow}>
                    <Text style={styles.forecastDay}>{t(item.day)}</Text>
                    
                    <View style={styles.forecastIconWrap}>
                      <Feather name={item.isRainy ? 'cloud-rain' : 'sun'} size={16} color={item.isRainy ? colors.primary : colors.accentAmber} />
                    </View>

                    <Text style={styles.forecastTempLow}>{item.minTemp}°</Text>

                    <View style={styles.barContainer}>
                      <View
                        style={[
                          styles.barFill,
                          tones.bar[item.tone],
                          percentWidth(Math.max(20, (item.maxTemp / 48) * 100)),
                        ]}
                      />
                    </View>

                    <Text style={styles.forecastTempHigh}>{item.maxTemp}°</Text>

                    <View style={[styles.forecastThiBadge, tones.soft[item.tone]]}>
                      <Text style={[styles.forecastThiBadgeText, tones.text[item.tone]]}>
                        THI {item.peakTHI}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* 8 Modular Bioclimatic Weather Tiles */}
            <Text style={styles.tilesSectionTitle}>{t('Bioclimatic Environmental Indicators')}</Text>
            <View style={styles.tilesGrid}>
              
              {/* Tile 1: Wind & Compass Direction */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="wind" size={14} color={colors.primary} />
                  <Text style={styles.tileHeaderLabel}>{t('Wind & Gusts')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>{currentWeather.wind} {t('km/h')}</Text>
                  <Text style={styles.tileSubText}>
                    {`${t('Gusts up to')}: ${currentWeather.windGusts} ${t('km/h')}`}
                  </Text>
                </View>
                <View style={styles.compassRow}>
                  <View style={styles.tileAccentPill}>
                    <Text style={[styles.tileAccentPillText, styles.windDirectionText]}>
                      {currentWeather.windName} ({currentWeather.windDegrees}°)
                    </Text>
                  </View>
                  <View style={styles.compassRing}>
                    <Feather 
                      name="navigation-2" 
                      size={18} 
                      color={colors.primary} 
                      style={{ transform: [{ rotate: `${currentWeather.windDegrees}deg` }] }}
                    />
                  </View>
                </View>
              </View>

              {/* Tile 2: Humidity & Dew Point */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="droplet" size={14} color={colors.primary} />
                  <Text style={styles.tileHeaderLabel}>{t('Humidity')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>{currentWeather.humidity}%</Text>
                  <Text style={styles.tileSubText}>
                    {`${t('Dew point')}: ${currentWeather.dewPoint}°`}
                  </Text>
                </View>
                <View style={[styles.tileAccentPill, styles.highMoistureBox]}>
                  <Text style={[styles.tileAccentPillText, styles.highMoistureText]}>
                    {currentWeather.humidity > 70 ? t('High Moisture') : t('Normal Range')}
                  </Text>
                </View>
              </View>

              {/* Tile 3: UV Index */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="sun" size={14} color={colors.accentAmber} />
                  <Text style={styles.tileHeaderLabel}>{t('UV Index')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>{currentWeather.uvIndex}</Text>
                  <Text style={styles.tileSubText}>
                    {currentWeather.uvIndex > 7 ? t('Very High: Keep cows under shed.') : t('Moderate solar exposure.')}
                  </Text>
                </View>
                <View style={styles.uvProgressBar}>
                  <View 
                    style={[
                      styles.uvProgressFill, 
                      tones.bar[currentWeather.uvIndex > 7 ? 'red' : 'amber'],
                      percentWidth((currentWeather.uvIndex / 11) * 100)
                    ]} 
                  />
                </View>
              </View>

              {/* Tile 4: Precipitation */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="cloud-rain" size={14} color={colors.primary} />
                  <Text style={styles.tileHeaderLabel}>{t('Precipitation')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>{currentWeather.rainToday} {t('mm')}</Text>
                  <Text style={styles.tileSubText}>
                    {currentWeather.rainToday > 0 ? t('Rain expected today.') : t('No rain expected today.')}
                  </Text>
                </View>
                <View style={[styles.tileAccentPill, styles.highMoistureBox]}>
                  <Text style={[styles.tileAccentPillText, styles.highMoistureText]}>
                    {`${t('Chance of rain')}: ${currentWeather.rainChance}%`}
                  </Text>
                </View>
              </View>

              {/* Tile 5: Atmospheric Visibility */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="eye" size={14} color={colors.textSecondary} />
                  <Text style={styles.tileHeaderLabel}>{t('Visibility')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>{currentWeather.visibilityKm} {t('km')}</Text>
                  <Text style={styles.tileSubText}>
                    {currentWeather.visibilityKm < 5 ? t('Smog or haze reported.') : t('Clear open view.')}
                  </Text>
                </View>
                <View style={[styles.tileAccentPill, styles.goodClarityBox]}>
                  <Text style={[styles.tileAccentPillText, styles.goodClarityText]}>
                    {currentWeather.visibilityKm > 8 ? t('Good clarity') : t('Reduced air view')}
                  </Text>
                </View>
              </View>

              {/* Tile 6: Barometric Pressure */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="compass" size={14} color={colors.primary} />
                  <Text style={styles.tileHeaderLabel}>{t('Pressure')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>{currentWeather.pressure} hPa</Text>
                  <Text style={styles.tileSubText}>
                    {t('Over the next 3 hours')}
                  </Text>
                </View>
                <View style={[styles.tileAccentPill, styles.standardBarometricBox]}>
                  <Text style={[styles.tileAccentPillText, styles.standardBarometricText]}>
                    {t(currentWeather.pressureTrend)}
                  </Text>
                </View>
              </View>

              {/* Tile 7: Sunrise & Sunset */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="sunrise" size={14} color={colors.accentAmber} />
                  <Text style={styles.tileHeaderLabel}>{t('Sun Schedule')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>{currentWeather.sunrise}</Text>
                  <Text style={styles.tileSubText}>
                    {`${t('Sunset')}: ${currentWeather.sunset}`}
                  </Text>
                </View>
                <View style={[styles.tileAccentPill, styles.grazeInMorningBox]}>
                  <Text style={[styles.tileAccentPillText, styles.grazeInMorningText]}>
                    {t('Graze in morning')}
                  </Text>
                </View>
              </View>

              {/* Tile 8: Moon & Celestial Phase */}
              <View style={styles.weatherTile}>
                <View style={styles.tileHeader}>
                  <Feather name="moon" size={14} color={colors.primary} />
                  <Text style={styles.tileHeaderLabel}>{t('Moon Phase')}</Text>
                </View>
                <View>
                  <Text style={styles.tileMainVal}>
                    {currentWeather.moon.illumination}%
                  </Text>
                  <Text style={styles.tileSubText}>
                    {t(currentWeather.moon.phaseName)}
                  </Text>
                </View>
                <View style={[styles.tileAccentPill, styles.daysToFullBox]}>
                  <Text style={[styles.tileAccentPillText, styles.daysToFullText]}>
                    {`${t('Days to full moon')}: ${currentWeather.moon.daysToFullMoon}`}
                  </Text>
                </View>
              </View>

            </View>

            {/* Veterinary Advisory Card */}
            <View style={styles.advisoryCard}>
              <View style={styles.advisoryHeader}>
                <MaterialCommunityIcons name="shield-alert-outline" size={20} color={colors.primary} />
                <Text style={styles.advisoryTitle}>{t('Veterinary Cooling Directives')}</Text>
              </View>

              <Text style={styles.advisoryBodyEn}>{t(advisoryRaw)}</Text>
            </View>
          </>
        )}
      </ScrollView>

      {/* Location Picker Modal */}
      <Modal
        visible={isLocationModalVisible}
        animationType="slide"
        transparent={true}
        statusBarTranslucent
        onRequestClose={() => setIsLocationModalVisible(false)}
      >
        <KeyboardPadding style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{t('Select Farm Location')}</Text>
                <Text style={styles.modalSubtitle}>
                  {t('Heat stress calculation relies on your area weather')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsLocationModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Feather name="x" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Auto Detect Location Button */}
            <TouchableOpacity
              style={styles.autoDetectBtn}
              onPress={requestAndDetectLocation}
              disabled={isDetectingLocation}
            >
              {isDetectingLocation ? (
                <ActivityIndicator size="small" color="#FFF" style={styles.autoDetectBtnBox} />
              ) : (
                <MaterialCommunityIcons name="crosshairs-gps" size={20} color="#FFF" style={styles.autoDetectBtnBox} />
              )}
              <Text style={styles.autoDetectBtnText}>
                {isDetectingLocation
                  ? t('Detecting Location...')
                  : t('Use Current Device Location')}
              </Text>
            </TouchableOpacity>

            {/* Search Input */}
            <View style={styles.searchBarContainer}>
              <Feather name="search" size={18} color={colors.textMuted} style={styles.autoDetectBtnBox} />
              <TextInput
                style={styles.searchInput}
                placeholder={t('Search any district or city...')}
                placeholderTextColor={colors.textMuted}
                value={searchQuery}
                onChangeText={handleSearchCity}
              />
              {searchLoading && <ActivityIndicator size="small" color={colors.primary} />}
              {searchQuery.length > 0 && !searchLoading && (
                <TouchableOpacity onPress={() => handleSearchCity('')}>
                  <Feather name="x" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>

            {/* Search Results List */}
            {searchResults.length > 0 && (
              <View style={styles.searchResultsBox}>
                {searchResults.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.searchResultItem}
                    onPress={() => selectDistrict(item)}
                  >
                    <Feather name="map-pin" size={16} color={colors.primary} style={styles.searchResultItemIcon} />
                    <View style={styles.currentDetectedFarmBox}>
                      <Text style={styles.searchResultName}>{item.name}</Text>
                      {item.province ? (
                        <Text style={styles.searchResultSub}>{item.province}</Text>
                      ) : null}
                    </View>
                    <DirectionIcon name="chevron-right" size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Quick Livestock Dairy Hubs */}
            <Text style={styles.sectionHeader}>{t('Major Livestock Hubs (Pakistan)')}</Text>
            <ScrollView style={styles.chipsScroll} contentContainerStyle={styles.chipsContainer}>
              {QUICK_DISTRICTS.map((cityName) => {
                const isSelected = currentLocation?.name.toLowerCase().includes(cityName.toLowerCase());
                return (
                  <TouchableOpacity
                    key={cityName}
                    style={[styles.districtChip, isSelected && styles.districtChipActive]}
                    onPress={() => selectQuickCity(cityName)}
                  >
                    <Feather
                      name="map-pin"
                      size={12}
                      color={isSelected ? '#FFF' : colors.primary}
                      style={styles.districtChipIcon}
                    />
                    <Text
                      style={[
                        styles.districtChipText,
                        isSelected && styles.districtChipTextActive,
                      ]}
                    >
                      {cityName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </KeyboardPadding>
      </Modal>

      <FarmerBottomNav params={{ userName, userId }} assistant />
    </View>
  );
}
