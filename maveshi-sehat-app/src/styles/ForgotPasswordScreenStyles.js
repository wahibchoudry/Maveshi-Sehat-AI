import { StyleSheet } from 'react-native';
import { RADIUS, TYPE } from '../utils/theme';
import { authFormStyles } from './shared';

export const getStyles = (colors, isDark) => StyleSheet.create({
    ...authFormStyles(colors, isDark),
  subTitle: { ...TYPE.body, marginTop: 8, color: colors.textSecondary },
  otpInput: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center'
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    padding: 14,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    marginBottom: 16
  },
  infoBannerText: { fontSize: 14, lineHeight: 20, marginLeft: 10, flex: 1, color: colors.textSecondary },
  timerRow: { alignItems: 'center', marginVertical: 12 },
  timerText: { fontSize: 14, fontWeight: '500', color: colors.textMuted },
  resendLink: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600'
  },
  bottomRow: {
    alignItems: 'center',
    marginTop: 28
  },
  backToLoginText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600'
  },

  sendResetCodeButton: { opacity: 0.7 },

  infoBannerEmail: { fontWeight: '700', color: colors.primary },
});
