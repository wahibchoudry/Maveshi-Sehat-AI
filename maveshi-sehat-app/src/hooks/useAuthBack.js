import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { subscribeTranslation } from '../utils/translate';

/**
 * Back handling of the login and register screens, for the on-screen and the hardware button.
 * Also re-renders the screen when translations arrive.
 */
export const useAuthBack = () => {
  const navigation = useNavigation();
  const [, setTick] = useState(0);

  const handleBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Welcome');
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [navigation]);

  useEffect(() => subscribeTranslation(() => setTick((tick) => tick + 1)), []);

  return handleBack;
};
