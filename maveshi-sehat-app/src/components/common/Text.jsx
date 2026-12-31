import React, { createContext, useContext } from 'react';
import { I18nManager, StyleSheet, Text as NativeText, TextInput as NativeTextInput } from 'react-native';
import { arrangeUrdu, isMostlyUrdu, plainText, urduTextStyle } from '../../utils/urduText';

const ParentSize = createContext(null); // The font size of the text around this one, if any

/** React Native's Text, with Urdu in its own fonts and read from the right. Use it instead of the original everywhere, with `heading` for a page title. */
export function Text({ style, heading, children, ...props }) {
  const parentSize = useContext(ParentSize);
  const content = plainText(children);
  const flat = StyleSheet.flatten(style);
  const urduStyle = urduTextStyle(content, flat, parentSize, heading);

  return (
    <ParentSize.Provider value={flat?.fontSize ?? parentSize ?? 14}>
      <NativeText {...props} style={urduStyle ? [style, urduStyle] : style}>
        {urduStyle && parentSize === null ? arrangeUrdu(children, content) : children}
      </NativeText>
    </ParentSize.Provider>
  );
}

/** React Native's TextInput, with the same rules for what is typed and for the hint. */
export function TextInput({ style, ...props }) {
  const content = props.value || props.defaultValue || props.placeholder || '';
  const flat = StyleSheet.flatten(style) || {};
  const urduStyle = urduTextStyle(content, { ...flat, fontSize: Math.min(flat.fontSize || 14, 16) });
  const fromRight = !flat.textAlign && !props.textAlign && (I18nManager.isRTL || isMostlyUrdu(content));

  return <NativeTextInput {...props} style={[style, urduStyle, fromRight && styles.fromRight]} />;
}

const styles = StyleSheet.create({
  fromRight: { textAlign: 'right' }
});
