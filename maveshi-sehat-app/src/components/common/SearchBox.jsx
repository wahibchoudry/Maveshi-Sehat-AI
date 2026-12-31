import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { TextInput } from './Text';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/SearchBoxStyles';

/** Search field for the lower part of a ScreenHeader. */
export default function SearchBox({ value, onChange, placeholder }) {
  const { colors } = useTheme();
  const styles = useStyles(getStyles);
  return (
    <View style={styles.box}>
      <Feather name="search" size={18} color={colors.textMuted} />
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={colors.inputPlaceholder}
        value={value}
        onChangeText={onChange}
        returnKeyType="search"
      />
      {value.length > 0 && (
        <TouchableOpacity onPress={() => onChange('')} style={styles.clear} accessibilityLabel={t('Clear')}>
          <Feather name="x" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      )}
    </View>
  );
}
