import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';

/**
 * Keeps its content above the keyboard. Android 15 and later no longer resize the window for the keyboard;
 * where it is still resized, the overlap is zero. Set `enabled` to false while a Modal on top has its own
 * text boxes: the screen below is not told when that keyboard closes.
 */
export default function KeyboardPadding({ enabled = true, style, children }) {
  const viewRef = useRef(null);
  const [padding, setPadding] = useState(0);

  useEffect(() => {
    setPadding(0);
    if (!enabled) return undefined;
    const shown = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => {
      viewRef.current?.measure((x, y, width, height, pageX, pageY) => {
        setPadding(Math.max(0, pageY + height - endCoordinates.screenY));
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => setPadding(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [enabled]);

  return <View ref={viewRef} style={[style, { paddingBottom: padding }]}>{children}</View>;
}
