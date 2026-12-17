import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { SessionStore } from '../infrastructure/secureSessionStore';
import type { AuthStore } from './authStore';

export type SignOutOutcome = 'signedOut' | 'offline' | 'failed';

export function createSignOut(
  authorizedFetch: AuthorizedFetch,
  sessionStore: SessionStore,
  authStore: AuthStore,
  authApiLogout: (
    accessToken: string,
  ) => ReturnType<import('../infrastructure/authApi').AuthApi['logout']>,
) {
  return async function signOut(): Promise<SignOutOutcome> {
    // Best-effort server revoke; always clear local session so the device can leave
    // even when the phone cannot reach the API (wrong host, Wi-Fi isolation, etc.).
    try {
      await authorizedFetch((token) => authApiLogout(token));
    } catch {
      // ignore — local clear still proceeds
    }
    await sessionStore.clear();
    authStore.getState().setSignedOut();
    return 'signedOut';
  };
}
