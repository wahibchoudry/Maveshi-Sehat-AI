import { StyleSheet } from 'react-native';
import { LIGHT_THEME, RADIUS } from '../utils/theme';
import { cardStyle } from './shared';

export const getStyles = (colors = LIGHT_THEME, isDark = false) => {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    scrollContent: { 
      paddingBottom: 88
    },

    // Urgent Heat Stress Warning Banner (High Danger)
    urgentBanner: {
      backgroundColor: colors.accentRedLight,
      borderWidth: 1.5,
      borderColor: colors.accentRed,
      marginHorizontal: 16,
      marginTop: 14,
      borderRadius: RADIUS.card,
      padding: 14,
    },
    urgentBannerTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 6,
    },
    urgentBannerTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.accentRed,
      flex: 1,
    },
    urgentBannerDesc: {
      fontSize: 12,
      color: colors.accentRed,
      lineHeight: 18,
      marginBottom: 10,
    },
    urgentVetBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: '#DC2626',
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: RADIUS.control,
      alignSelf: 'flex-start',
    },
    urgentVetBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '600',
    },

    // Location Banner
    locationBanner: {
      ...cardStyle(colors, isDark),
      marginHorizontal: 16,
      marginTop: 14,
      borderRadius: RADIUS.card,
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    locationBannerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 10,
    },
    locationIconWrap: {
      width: 40,
      height: 40,
      borderRadius: RADIUS.pill,
      backgroundColor: colors.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    locationBannerLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    locationBannerValue: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      marginTop: 1,
    },
    changeLocBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.control,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      gap: 4,
    },
    changeLocBtnText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
    },

    loadingContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
    },
    loadingText: {
      marginTop: 12,
      paddingHorizontal: 24,
      textAlign: 'center',
      fontSize: 14,
      color: colors.textSecondary,
    },

    // Main Livestock THI Dashboard Card
    mainCard: {
      ...cardStyle(colors, isDark),
      marginHorizontal: 16,
      borderRadius: RADIUS.card,
      padding: 18,
      marginTop: 14,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
    },
    cardHeaderLeft: {
      flex: 1,
      marginRight: 10,
    },
    cardTitle: { 
      fontSize: 16, 
      fontWeight: '700', 
      color: colors.textPrimary 
    },
    cardSubtitle: { 
      fontSize: 12, 
      color: colors.textSecondary, 
      marginTop: 2 
    },

    gaugeContainer: {
      alignItems: 'center',
      marginBottom: 10,
    },
    gaugeCircle: {
      width: 130,
      height: 130,
      borderRadius: RADIUS.pill,
      borderWidth: 8,
      borderStyle: 'dashed',
      justifyContent: 'center',
      alignItems: 'center',
    },
    gaugeValue: { 
      fontSize: 38, 
      fontWeight: '700',
      color: colors.textPrimary,
    },
    gaugeLabel: { 
      fontSize: 12, 
      color: colors.textSecondary, 
      marginTop: -2,
      fontWeight: '600',
    },

    gaugeDescWrap: {
      alignItems: 'center',
      marginBottom: 16,
      paddingHorizontal: 8,
    },
    gaugeDescEn: {
      textAlign: 'center',
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    gaugeDescUr: {
      textAlign: 'center',
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 20,
      marginTop: 2,
    },

    // 3 Quick Metrics Row
    metricsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    metricBox: {
      alignItems: 'center',
      backgroundColor: colors.surfaceAlt,
      paddingVertical: 12,
      paddingHorizontal: 6,
      borderRadius: RADIUS.control,
      width: '31%',
      borderWidth: 1,
      borderColor: colors.border,
    },
    metricIconBg: {
      width: 32,
      height: 32,
      borderRadius: RADIUS.pill,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 4,
    },
    metricValue: { 
      fontSize: 16, 
      fontWeight: '700', 
      color: colors.textPrimary 
    },
    metricLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 2, textAlign: 'center', fontWeight: '600' },

    // 24-Hour Hourly Conditions & THI Carousel
    hourlyCard: {
      ...cardStyle(colors, isDark),
      marginHorizontal: 16,
      borderRadius: RADIUS.card,
      paddingVertical: 16,
      paddingHorizontal: 18,
      marginTop: 14,
    },
    hourlyTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    hourlyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    hourlySub: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    hourlyTabs: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceAlt,
      borderRadius: RADIUS.control,
      padding: 3,
      marginBottom: 12,
    },
    hourlyTabBtn: {
      flex: 1,
      paddingVertical: 5,
      borderRadius: RADIUS.control,
      alignItems: 'center',
    },
    hourlyTabBtnActive: {
      backgroundColor: colors.card,
    },
    hourlyTabText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    hourlyTabTextActive: {
      color: colors.primary,
      fontWeight: '700',
    },
    hourlyScrollList: {
      flexDirection: 'row',
      paddingVertical: 4,
    },
    hourlyItem: {
      alignItems: 'center',
      marginRight: 14,
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderRadius: RADIUS.control,
      backgroundColor: colors.surfaceAlt,
      minWidth: 54,
      borderWidth: 1,
      borderColor: colors.border,
    },
    hourlyItemActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight,
    },
    hourlyItemTime: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 6,
    },
    hourlyItemIcon: {
      marginBottom: 6,
    },
    hourlyItemVal: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    hourlyThiDot: {
      width: 6,
      height: 6,
      borderRadius: RADIUS.pill,
      marginTop: 4,
    },

    // 7-to-10 Day Forecast Card
    forecastCard: {
      ...cardStyle(colors, isDark),
      marginHorizontal: 16,
      borderRadius: RADIUS.card,
      padding: 18,
      marginTop: 14,
    },
    forecastHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 14,
    },
    forecastTitle: { 
      fontSize: 16, 
      fontWeight: '700', 
      color: colors.textPrimary 
    },
    forecastSubtitle: { 
      fontSize: 12, 
      color: colors.textSecondary, 
    },
    forecastRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderLight,
    },
    forecastDay: { 
      width: 50, 
      fontSize: 12, 
      color: colors.textPrimary, 
      fontWeight: '600' 
    },
    forecastIconWrap: { 
      width: 32,
      alignItems: 'center',
    },
    forecastTempLow: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      width: 30,
      textAlign: 'right',
    },
    barContainer: {
      flex: 1,
      height: 6,
      backgroundColor: colors.border,
      borderRadius: 3,
      marginHorizontal: 10,
      overflow: 'hidden',
    },
    barFill: {
      height: '100%',
      borderRadius: 3,
    },
    forecastTempHigh: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
      width: 32,
    },
    forecastThiBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: RADIUS.pill,
      marginLeft: 6,
    },
    forecastThiBadgeText: {
      fontSize: 12,
      fontWeight: '600',
    },

    // 8 Bioclimatic Modular Tiles (2-Column Grid)
    tilesSectionTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      marginHorizontal: 18,
      marginTop: 20,
      marginBottom: 10,
    },
    tilesGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: 12,
      gap: 10,
    },
    weatherTile: {
      width: '48%',
      ...cardStyle(colors, isDark),
      borderRadius: RADIUS.card,
      padding: 14,
      justifyContent: 'space-between',
      minHeight: 130,
    },
    tileHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
    },
    tileHeaderLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tileMainVal: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 28,
    },
    tileSubText: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
      marginTop: 4,
    },
    tileAccentPill: {
      alignSelf: 'flex-start',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.pill,
      marginTop: 6,
    },
    tileAccentPillText: {
      fontSize: 12,
      fontWeight: '600',
    },

    // Compass graphic in wind tile
    compassRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
    },
    compassRing: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
    },

    // UV Index Progress Bar
    uvProgressBar: {
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.border,
      marginTop: 8,
      overflow: 'hidden',
    },
    uvProgressFill: {
      height: '100%',
      borderRadius: 3,
    },

    // Veterinary Action Protocols Card
    advisoryCard: {
      backgroundColor: colors.primaryLight,
      marginHorizontal: 16,
      marginTop: 16,
      borderRadius: RADIUS.card,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    advisoryHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
      gap: 8,
    },
    advisoryTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.primary,
    },
    advisoryBodyEn: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },

    // Modal styles
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.6)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      padding: 20,
      maxHeight: '80%',
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    modalSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    modalCloseBtn: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.pill,
      backgroundColor: colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    autoDetectBtn: {
      flexDirection: 'row',
      backgroundColor: colors.primaryFill,
      borderRadius: RADIUS.control,
      minHeight: 46,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    autoDetectBtnText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
    searchBarContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.inputBackground,
      borderRadius: RADIUS.control,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.inputBorder,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.inputText,
      paddingVertical: 4,
    },
    searchResultsBox: {
      backgroundColor: colors.card,
      borderRadius: RADIUS.control,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
      maxHeight: 180,
    },
    searchResultItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    searchResultName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    searchResultSub: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    sectionHeader: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      marginTop: 6,
      marginBottom: 10,
    },
    chipsScroll: {
      maxHeight: 180,
    },
    chipsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingBottom: 10,
    },
    districtChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primaryLight,
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: RADIUS.pill,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    districtChipActive: {
      backgroundColor: colors.primaryFill,
      borderColor: colors.primary,
    },
    districtChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    districtChipTextActive: {
      color: '#FFFFFF',
    },

    safeAreaScroll: { flex: 1, backgroundColor: colors.background },
    currentDetectedFarmBox: { flex: 1 },
    metricIconHeat: { backgroundColor: colors.accentRedLight },
    metricIconHumidity: { backgroundColor: colors.primaryLight },
    metricIconWind: { backgroundColor: colors.primaryLight },
    windDirectionText: { color: colors.primary },
    highMoistureBox: { backgroundColor: colors.primaryLight },
    highMoistureText: { color: colors.primary },
    goodClarityBox: { backgroundColor: colors.surfaceAlt },
    goodClarityText: { color: colors.textSecondary },
    standardBarometricBox: { backgroundColor: colors.primaryLight },
    standardBarometricText: { color: colors.primary },
    grazeInMorningBox: { backgroundColor: colors.accentAmberLight },
    grazeInMorningText: { color: colors.accentAmberText },
    daysToFullBox: { backgroundColor: colors.primaryLight },
    daysToFullText: { color: colors.primary },
    autoDetectBtnBox: { marginRight: 8 },
    searchResultItemIcon: { marginRight: 10 },
    districtChipIcon: { marginRight: 4 },
  });
};

export default getStyles();
