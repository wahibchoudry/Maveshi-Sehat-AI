/**
 * Maveshi Sehat AI — Unified Design Tokens & Color Palette
 * Complies with Human-Computer Interaction (HCI) principles and WCAG AA contrast standards.
 */

export const PALETTE = {
  // Emerald / Primary Green (Livestock & Health)
  emerald50: '#ECFDF5',
  emerald100: '#D1FAE5',
  emerald200: '#A7F3D0',
  emerald300: '#6EE7B7',
  emerald400: '#34D399',
  emerald500: '#10B981',
  emerald600: '#059669',
  emerald700: '#047857',
  emerald800: '#065F46',
  emerald900: '#064E3B',

  // Cobalt / Royal Blue (Consultations, Telehealth, Doctor)
  blue50: '#EFF6FF',
  blue100: '#DBEAFE',
  blue200: '#BFDBFE',
  blue400: '#60A5FA',
  blue500: '#3B82F6',
  blue600: '#2563EB',
  blue700: '#1D4ED8',
  blue900: '#1E3A8A',

  // Sunset Amber (Alerts, Heat Stress, Moderate Risk)
  amber50: '#FFFBEB',
  amber100: '#FEF3C7',
  amber200: '#FDE68A',
  amber400: '#FBBF24',
  amber500: '#F59E0B',
  amber600: '#D97706',
  amber700: '#B45309',
  amber900: '#78350F',

  // Coral / Crimson Red (Critical, High Risk, Danger)
  red50: '#FEF2F2',
  red100: '#FEE2E2',
  red200: '#FECACA',
  red400: '#F87171',
  red500: '#EF4444',
  red600: '#DC2626',
  red700: '#B91C1C',
  red900: '#7F1D1D',

  // Amethyst / Purple (Marketplace, Records, Transactions)
  purple50: '#F5F3FF',
  purple100: '#EDE9FE',
  purple200: '#DDD6FE',
  purple400: '#A78BFA',
  purple500: '#8B5CF6',
  purple600: '#7C3AED',
  purple700: '#6D28D9',
  purple900: '#4C1D95',

  // Cyan / Teal (Metrics, Diagnostics)
  teal50: '#F0FDFA',
  teal100: '#CCFBF1',
  teal400: '#2DD4BF',
  teal500: '#14B8A6',
  teal600: '#0D9488',

  // Neutral Slate Scales
  slate50: '#F8FAFC',
  slate100: '#F1F5F9',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#1E293B',
  slate850: '#162235',
  slate900: '#0F172A',
  slate950: '#0B1120',

  white: '#FFFFFF',
  black: '#000000',
};

export const LIGHT_THEME = {
  isDark: false,
  background: '#EAF0ED',
  card: PALETTE.white,
  cardElevated: '#F4F8F6',
  cardHover: '#EEF3F1',
  surfaceAlt: '#EEF3F1',
  border: '#DCE5E0',
  borderLight: '#E8EEEB',

  textPrimary: PALETTE.slate800,
  textSecondary: PALETTE.slate600,
  textMuted: '#5B6B7C',
  textInverse: PALETTE.white,

  primary: PALETTE.emerald700,
  primaryFill: PALETTE.emerald700, // Behind white text: buttons and the scan card
  primaryLight: PALETTE.emerald50,
  primaryBorder: PALETTE.emerald200,

  accentAmber: PALETTE.amber600,
  accentAmberText: '#B45309',
  accentAmberLight: PALETTE.amber50,
  accentAmberBorder: PALETTE.amber200,

  accentRed: PALETTE.red600,
  accentRedLight: PALETTE.red50,
  accentRedBorder: PALETTE.red200,

  headerBackground: PALETTE.emerald700,
  headerText: PALETTE.white,
  navBackground: PALETTE.white,
  navBorder: '#DCE5E0',
  navActive: PALETTE.emerald700,
  navInactive: PALETTE.slate500,

  inputBackground: PALETTE.white,
  inputBorder: '#CFDAD4',
  inputText: PALETTE.slate800,
  inputPlaceholder: PALETTE.slate500,

  statusBar: 'light-content',
};

export const DARK_THEME = {
  isDark: true,
  background: '#0E1513',
  card: '#18221E',
  cardElevated: '#1D2924',
  cardHover: '#25332D',
  surfaceAlt: '#25332D',
  border: '#2C3B35',
  borderLight: '#25322D',

  textPrimary: '#E9EFEC',
  textSecondary: '#B9C6C0',
  textMuted: '#94A59D',
  textInverse: '#0E1513',

  primary: '#5CC9A0',
  primaryFill: '#0B7A57', // Behind white text: buttons and the scan card
  primaryLight: 'rgba(92, 201, 160, 0.14)',
  primaryBorder: 'rgba(92, 201, 160, 0.3)',

  accentAmber: PALETTE.amber400,
  accentAmberText: PALETTE.amber400,
  accentAmberLight: 'rgba(245, 158, 11, 0.15)',
  accentAmberBorder: 'rgba(251, 191, 36, 0.3)',

  accentRed: PALETTE.red400,
  accentRedLight: 'rgba(239, 68, 68, 0.15)',
  accentRedBorder: 'rgba(248, 113, 113, 0.3)',

  headerBackground: '#131C19',
  headerText: '#E9EFEC',
  navBackground: '#131C19',
  navBorder: '#25322D',
  navActive: '#5CC9A0',
  navInactive: '#94A59D',

  inputBackground: '#1D2924',
  inputBorder: '#33443D',
  inputText: '#E9EFEC',
  inputPlaceholder: '#94A59D',

  statusBar: 'light-content',
};

export const HCI = {
  minTouchSize: 48,
  borderRadiusSmall: 10,
  borderRadiusMedium: 16,
  borderRadiusLarge: 24,
  borderRadiusPill: 999,
  spacingXs: 4,
  spacingSm: 8,
  spacingMd: 16,
  spacingLg: 24,
  spacingXl: 32,
};

/** The only corner sizes: cards, then buttons and inputs, then badges and round buttons. */
export const RADIUS = { card: 16, control: 12, pill: 999 };

/** The only text styles. Bold is for titles and key numbers; nothing is smaller than 12. */
export const TYPE = {
  title: { fontSize: 20, fontWeight: '700' },
  number: { fontSize: 20, fontWeight: '700' },
  section: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 14, fontWeight: '600' },
  body: { fontSize: 14, fontWeight: '400' },
  small: { fontSize: 12, fontWeight: '500' },
};
