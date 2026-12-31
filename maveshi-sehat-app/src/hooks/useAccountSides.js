import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { leaveLostVetSide, loadSides } from '../utils/accountSides';

/** Which sides the account has, checked each time the screen opens. Null until known. */
export default function useAccountSides() {
  const navigation = useNavigation();
  const [sides, setSides] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const loaded = await loadSides();
      setSides(loaded);
      setError('');
      leaveLostVetSide(navigation, loaded);
    } catch (err) {
      setError(err.message);
    }
  }, [navigation]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  return { sides, setSides, error, reload: load };
}
