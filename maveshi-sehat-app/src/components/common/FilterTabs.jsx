import React from 'react';
import { ScrollView, TouchableOpacity } from 'react-native';
import { Text } from './Text';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/FilterTabsStyles';

/** Row of round tabs below a header. `tabs` is a list of { id, label, count }; the count is optional. */
export default function FilterTabs({ tabs, value, onChange }) {
  const styles = useStyles(getStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.content}>
      {tabs.map(({ id, label, count }) => {
        const selected = id === value;
        return (
          <TouchableOpacity
            key={id}
            style={[styles.tab, selected && styles.tabActive]}
            onPress={() => onChange(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.text, selected && styles.textActive]}>
              {count === undefined ? label : `${label} (${count})`}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
