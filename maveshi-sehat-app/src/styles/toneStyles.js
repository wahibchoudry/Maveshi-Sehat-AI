import { StyleSheet } from 'react-native';

const TONES = ['green', 'amber', 'red', 'grey'];

const toneColors = (colors) => ({
  green: { strong: colors.primary, soft: colors.primaryLight },
  amber: { strong: colors.accentAmberText, soft: colors.accentAmberLight },
  red: { strong: colors.accentRed, soft: colors.accentRedLight },
  grey: { strong: colors.textSecondary, soft: colors.surfaceAlt },
});

const perTone = (getStyle) => StyleSheet.create(Object.fromEntries(TONES.map((tone) => [tone, getStyle(tone)])));

/**
 * Styles of the four status tones: green (good), amber (waiting or careful), red (danger) and grey (neutral).
 * `text`, `soft` (pale background), `bar` (strong background) and `border` each hold a style per tone.
 */
export const getToneStyles = (colors) => {
  const tones = toneColors(colors);
  return {
    text: perTone((tone) => ({ color: tones[tone].strong })),
    soft: perTone((tone) => ({ backgroundColor: tones[tone].soft })),
    bar: perTone((tone) => ({ backgroundColor: tones[tone].strong })),
    border: perTone((tone) => ({ borderColor: tones[tone].strong })),
  };
};

/** Width of the filled part of a progress bar. */
export const percentWidth = (percent) => ({ width: `${Math.min(100, Math.max(0, percent || 0))}%` });
