import { StyleSheet } from 'react-native';

export const getStyles = (colors, isDark) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0E1513', justifyContent: 'space-between', paddingVertical: 48 },
  person: { alignItems: 'center', paddingHorizontal: 24 },
  kind: { color: '#A7B5AE', fontSize: 14, fontWeight: '600', marginBottom: 48 },
  avatar: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: 'rgba(5, 150, 105, 0.25)',
    borderWidth: 3,
    borderColor: '#0B7A57',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24
  },
  avatarConnected: { borderColor: '#0B7A57' },
  avatarText: { color: '#FFF', fontSize: 52, fontWeight: '800' },
  name: { color: '#FFF', fontSize: 26, fontWeight: '800', textAlign: 'center' },
  role: { color: '#A7B5AE', fontSize: 14, marginTop: 6 },
  status: { color: '#5CC9A0', fontSize: 18, fontWeight: '700', marginTop: 20 },
  controls: { flexDirection: 'row', justifyContent: 'space-evenly', paddingHorizontal: 16 },
  control: { alignItems: 'center', width: 96 },
  controlCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8
  },
  controlActive: { backgroundColor: '#FFF' },
  endCircle: { backgroundColor: '#DC2626' },
  controlLabel: { color: '#C9D5CF', fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
