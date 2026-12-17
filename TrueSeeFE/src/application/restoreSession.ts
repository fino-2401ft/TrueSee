import type { SessionStore } from '../infrastructure/secureSessionStore';
import type { AuthStore } from './authStore';

const RESTORE_TIMEOUT_MS = 3_000;

export function createRestoreSession(
  sessionStore: SessionStore,
  authStore: AuthStore,
) {
  return async function restoreSession(): Promise<void> {
    authStore.getState().setRestoring();
    const timed = Promise.race([
      sessionStore.load(),
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), RESTORE_TIMEOUT_MS),
      ),
    ]);
    const session = await timed;
    if (!session) {
      authStore.getState().setSignedOut();
      return;
    }
    // The stored profile lets name and avatar show at once, even offline.
    authStore.getState().setSignedIn(session.user);
  };
}
