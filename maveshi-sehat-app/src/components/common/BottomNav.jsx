import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from './Text';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useBottomSpace from '../../hooks/useBottomSpace';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/BottomNavStyles';
import AssistantButton from './AssistantButton';

/**
 * Bottom menu. `tabs` is a list of { screen, label, icon, Icon }; `active` is the highlighted screen.
 * `assistant` adds the round AI button above it, for pages that have nothing else in that corner.
 */
export default function BottomNav({ tabs, active, activeIsLink = false, assistant = false, params }) {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useStyles(getStyles);
  const bottomSpace = useBottomSpace(8);
  return (
    <>
      {assistant && <AssistantButton params={params} />}
      <View style={[styles.bar, bottomSpace]}>
        {tabs.map(({ screen, label, icon, Icon = Feather }) => {
          const selected = screen === active;
          return (
            <TouchableOpacity
              key={screen}
              style={styles.item}
              onPress={() => { if (!selected || activeIsLink) navigation.navigate(screen, params); }}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Icon name={icon} size={24} color={selected ? colors.navActive : colors.navInactive} />
              <Text numberOfLines={1} style={[styles.label, selected && styles.labelActive]}>{t(label)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
}
