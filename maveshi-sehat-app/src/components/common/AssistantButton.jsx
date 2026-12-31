import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { t } from '../../utils/translate';
import useBottomSpace from '../../hooks/useBottomSpace';
import useStyles from '../../hooks/useStyles';
import { getStyles, NAV_HEIGHT } from '../../styles/AssistantButtonStyles';

/** Round button in the corner above the bottom menu that opens the AI assistant. */
export default function AssistantButton({ params }) {
  const navigation = useNavigation();
  const styles = useStyles(getStyles);
  const aboveNav = useBottomSpace(8, NAV_HEIGHT);
  return (
    <View style={[styles.corner, aboveNav]} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.button}
        onPress={() => navigation.navigate('Chatbot', params)}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={t('AI Assistant')}
      >
        <MaterialCommunityIcons name="robot-happy-outline" size={30} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}
