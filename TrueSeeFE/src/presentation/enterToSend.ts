import { Platform, type TextInputKeyPressEvent } from 'react-native';

/**
 * For `onKeyPress` of a message box: on a computer Enter sends and Shift+Enter
 * starts a new line. On phones Enter keeps starting a new line.
 */
export function isSendKey(event: TextInputKeyPressEvent): boolean {
  if (Platform.OS !== 'web') return false;
  const key = event.nativeEvent as TextInputKeyPressEvent['nativeEvent'] & {
    shiftKey?: boolean;
    /** An input method, such as Telex, is still building the word. */
    isComposing?: boolean;
  };
  if (key.key !== 'Enter' || key.shiftKey || key.isComposing) return false;
  event.preventDefault();
  return true;
}
