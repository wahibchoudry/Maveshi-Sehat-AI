import React from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from './Text';
import Feather from 'react-native-vector-icons/Feather';
import KeyboardPadding from './KeyboardPadding';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/BottomSheetStyles';
import useBottomSpace from '../../hooks/useBottomSpace';

/** Panel that slides up from the bottom, with a title, a close button and `footer` below the scrolling content. */
export default function BottomSheet({ visible, title, subtitle, onClose, footer, children }) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  const bottomSpace = useBottomSpace(16);
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="slide" onRequestClose={onClose}>
      <KeyboardPadding style={styles.overlay}>
        <View style={[styles.sheet, bottomSpace]}>
          <View style={styles.head}>
            <View style={styles.titles}>
              <Text style={styles.title}>{title}</Text>
              {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
            </View>
            <TouchableOpacity style={styles.close} onPress={onClose} accessibilityLabel={t('Close')}>
              <Feather name="x" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer && <View style={styles.footer}>{footer}</View>}
        </View>
      </KeyboardPadding>
    </Modal>
  );
}
