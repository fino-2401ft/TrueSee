import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { PushPlatform } from '../domain/pushRegistration';

/*
 * Only the permission and the device token come from expo-notifications. What
 * is shown, and when, is decided by modules/truesee-push.
 */

export async function ensurePushPermissions(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/**
 * Firebase token of this device. Null without Google services, or in a build
 * made without google-services.json.
 */
export async function getPushToken(): Promise<string | null> {
  // iOS returns an APNs token, which the server cannot use.
  if (Platform.OS !== 'android') return null;
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    return typeof token.data === 'string' ? token.data : null;
  } catch {
    return null;
  }
}

export function currentPushPlatform(): PushPlatform {
  return Platform.OS === 'ios' ? 'IOS' : 'ANDROID';
}
