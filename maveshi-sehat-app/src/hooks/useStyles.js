import { useMemo } from 'react';
import { useTheme } from '../utils/themeContext';

/** The styles of a screen or component from its own file in `src/styles`, for the current theme. */
export default function useStyles(getStyles) {
  const { colors, isDark } = useTheme();
  return useMemo(() => getStyles(colors, isDark), [getStyles, colors, isDark]);
}
