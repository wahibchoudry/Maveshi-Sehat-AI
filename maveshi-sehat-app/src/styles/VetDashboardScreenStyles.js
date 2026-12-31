import { StyleSheet } from 'react-native';
import { TYPE } from '../utils/theme';

export const getStyles = (colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingTop: 4, paddingHorizontal: 16, paddingBottom: 72 }, // Room for the assistant button
  stats: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.2)' },
  section: { marginBottom: 4 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 4 },
  sectionTitle: { ...TYPE.section, color: colors.textPrimary },
  viewAll: { ...TYPE.label, paddingVertical: 10, color: colors.primary },
});
