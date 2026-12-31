import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Padding that keeps content above the phone's own navigation bar: at least `min`, plus `extra`. */
export default function useBottomSpace(min = 12, extra = 0) {
  const { bottom } = useSafeAreaInsets();
  return { paddingBottom: Math.max(bottom, min) + extra };
}
