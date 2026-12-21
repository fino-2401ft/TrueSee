import type { PushPlatform } from '../domain/pushRegistration';

/*
 * The browser gets no pushes: while the page is open, the socket delivers
 * messages. Nothing here asks for the browser's notification permission.
 */

export function ensurePushPermissions(): Promise<boolean> {
  return Promise.resolve(false);
}

export function getPushToken(): Promise<string | null> {
  return Promise.resolve(null);
}

/** Never sent, because there is no token to register. */
export function currentPushPlatform(): PushPlatform {
  return 'ANDROID';
}
