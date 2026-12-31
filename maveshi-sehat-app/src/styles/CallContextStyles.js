import { StyleSheet } from 'react-native';

export const getStyles = (colors, isDark) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(14, 21, 19, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 9999
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#18221E',
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(52, 211, 153, 0.3)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 20
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    backgroundColor: 'rgba(52, 211, 153, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14
  },
  dotPulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#5CC9A0',
    marginRight: 6
  },
  securityText: {
    color: '#5CC9A0',
    fontSize: 12,
    fontWeight: '700'
  },
  avatarGlow: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(5, 150, 105, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16
  },
  avatarInner: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#0B7A57',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#5CC9A0'
  },
  avatarInitial: {
    fontSize: 38,
    fontWeight: '800',
    color: '#FFF'
  },
  callerName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 6,
    textAlign: 'center'
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(5, 150, 105, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginBottom: 12
  },
  roleText: {
    color: '#5CC9A0',
    fontSize: 12,
    fontWeight: '700'
  },
  ringingSubtitle: {
    color: '#A7B5AE',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 26,
    paddingHorizontal: 10
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 10
  },
  actionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 18,
    minWidth: 120,
    elevation: 4
  },
  declineBtn: {
    backgroundColor: '#DC2626'
  },
  acceptBtn: {
    backgroundColor: '#0B7A57'
  },
  btnLabel: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6
  },
  roleBadgeIcon: { marginRight: 4 },
});
