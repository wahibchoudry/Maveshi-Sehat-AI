import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import BottomSheet from '../common/BottomSheet';
import { FieldLabel, TextField } from '../common/FormParts';
import { ActionButton } from '../consultation/CaseParts';
import { useTheme } from '../../utils/themeContext';
import { t } from '../../utils/translate';
import useStyles from '../../hooks/useStyles';
import { getStyles } from '../../styles/RatingReviewModalStyles';

/** The farmer's rating of a closed case. */
export default function RatingReviewModal({
  visible, partnerName, starRating, setStarRating, farmerReview, setFarmerReview, ratingSubmitting, onSubmitRating, onClose
}) {
  const styles = useStyles(getStyles);
  const { colors } = useTheme();
  return (
    <BottomSheet
      visible={visible}
      title={t('Rate Your Consultation')}
      subtitle={partnerName}
      onClose={onClose}
      footer={(
        <ActionButton label={t('Submit Review')} busy={ratingSubmitting} disabled={!starRating} onPress={onSubmitRating} />
      )}
    >
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity key={star} style={styles.star} onPress={() => setStarRating(star)} accessibilityLabel={`${star} / 5`}>
            <MaterialCommunityIcons
              name={star <= starRating ? 'star' : 'star-outline'}
              size={38}
              color={star <= starRating ? colors.accentAmber : colors.textMuted}
            />
          </TouchableOpacity>
        ))}
      </View>
      <FieldLabel>{t('Comment (optional)')}</FieldLabel>
      <TextField multiline value={farmerReview} onChangeText={setFarmerReview} placeholder={t('How did the doctor help you?')} />
    </BottomSheet>
  );
}
