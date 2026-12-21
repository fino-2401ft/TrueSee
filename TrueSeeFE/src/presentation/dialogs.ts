import { Alert } from 'react-native';

/** Asks before something is deleted; true when the person agrees. */
export function confirmDelete(
  title: string,
  message: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export function showNotice(title: string, message: string): void {
  Alert.alert(title, message);
}
