import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text, TextInput } from './Text';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/FormPartsStyles';

export function FieldLabel({ children }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return <Text style={[styles.label, styles.fieldLabelText]}>{children}</Text>;
}

/** Text box with an optional error below it. Other props go to the TextInput. */
export function TextField({ error, style, ...props }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <>
      <TextInput
        style={[
          styles.input,
          [styles.textFieldInput, error ? styles.textFieldInputOn : styles.textFieldInputOff],
          props.multiline && styles.multiline,
          style
        ]}
        placeholderTextColor={colors.inputPlaceholder}
        {...props}
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
    </>
  );
}

/** One choice out of a few, `[{ value, label }]`, as a row of buttons or, with `stacked`, a list. */
export function ChoiceButtons({ options, value, onChange, stacked }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <View style={stacked ? styles.stacked : styles.wrapped}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <TouchableOpacity
            key={option.value}
            style={[styles.choice, (selected ? styles.stackedButtonOn : styles.stackedButtonOff)]}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.choiceText, (selected ? styles.choiceTextOn : styles.fieldLabelText)]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
