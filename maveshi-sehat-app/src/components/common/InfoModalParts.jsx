import React, { useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from './Text';
import Feather from 'react-native-vector-icons/Feather';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';

/** Heading and paragraph pairs of an information modal. */
export function InfoSections({ styles, sections }) {
  return sections.map(({ heading, text }) => (
    <React.Fragment key={heading}>
      <Text style={styles.infoModalHeading}>{heading}</Text>
      <Text style={styles.infoModalText}>{text}</Text>
    </React.Fragment>
  ));
}

/** Questions that expand to show their answer, one at a time. */
export function FaqList({ styles, items }) {
  const { colors } = useTheme();
  const [expandedId, setExpandedId] = useState(null);
  return items.map((faq) => {
    const isOpen = expandedId === faq.id;
    return (
      <View key={faq.id} style={styles.faqItem}>
        <TouchableOpacity
          style={styles.faqQuestion}
          onPress={() => setExpandedId(isOpen ? null : faq.id)}
          accessibilityRole="button"
          activeOpacity={0.7}
        >
          <Text style={styles.faqQuestionText}>{faq.question}</Text>
          <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
        </TouchableOpacity>
        {isOpen && <Text style={styles.faqAnswer}>{faq.answer}</Text>}
      </View>
    );
  });
}

/** Modal that slides up with an icon, a title, a close button and scrolling content. */
export function InfoSheet({ styles, visible, onClose, icon, title, children }) {
  const { colors } = useTheme();
  return (
    <Modal animationType="slide" transparent statusBarTranslucent visible={visible} onRequestClose={onClose}>
      <View style={styles.modalBg}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.infoModalTitleRow}>
              <View style={styles.infoModalIcon}>
                <Feather name={icon} size={18} color={colors.primary} />
              </View>
              <Text style={styles.modalTitle}>{title}</Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityLabel={t('Close')}>
              <Feather name="x" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.infoModalContent}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
