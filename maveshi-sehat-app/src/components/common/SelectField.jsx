import React, { useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Text } from './Text';
import SearchBox from './SearchBox';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/SelectFieldStyles';

const SEARCH_FROM = 8; // Shorter lists fit without a search box

function Option({ label, selected, icon, onPress }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[styles.option, selected && styles.optionOn]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      {!!icon && <Feather name={icon} size={18} color={colors.primary} />}
      <Text style={[styles.optionText, selected && styles.optionTextOn]} numberOfLines={1}>{label}</Text>
      {selected && <Feather name="check" size={18} color={colors.primary} />}
    </TouchableOpacity>
  );
}

/**
 * Dropdown for one choice out of a list of any length, `[{ value, label }]`. Long lists get a search box.
 * `extra` is one more choice that always stays in sight below the list.
 */
export default function SelectField({ options, extra, value, onChange, placeholder, searchPlaceholder }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selected = [...options, extra].find((option) => option && option.value === value);
  const wanted = search.trim().toLowerCase();
  const shown = options.filter(({ label }) => label.toLowerCase().includes(wanted));

  const toggle = () => {
    setSearch('');
    setOpen(!open);
  };
  const choose = (next) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <View>
      <TouchableOpacity
        style={[styles.field, open && styles.fieldOpen]}
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={[styles.value, !selected && styles.placeholder]} numberOfLines={1}>{selected?.label || placeholder}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
      </TouchableOpacity>
      {open && (
        <View style={styles.panel}>
          {options.length >= SEARCH_FROM && <SearchBox value={search} onChange={setSearch} placeholder={searchPlaceholder} />}
          <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {shown.map((option) => (
              <Option
                key={option.value}
                label={option.label}
                selected={option.value === value}
                onPress={() => choose(option.value)}
              />
            ))}
            {shown.length === 0 && <Text style={styles.empty}>{t('Nothing found')}</Text>}
          </ScrollView>
          {!!extra && (
            <View style={styles.extra}>
              <Option label={extra.label} icon="plus" selected={extra.value === value} onPress={() => choose(extra.value)} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}
