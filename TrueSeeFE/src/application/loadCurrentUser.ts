import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { AuthApi } from '../infrastructure/authApi';
import type { SessionStore } from '../infrastructure/secureSessionStore';
import type { AuthStore } from './authStore';

export type LoadCurrentUserOutcome = 'ok' | 'rejected' | 'offline' | 'failed';

export function createLoadCurrentUser(
  authorizedFetch: AuthorizedFetch,
  authApi: AuthApi,
  sessionStore: SessionStore,
  authStore: AuthStore,
) {
  return async function loadCurrentUser(): Promise<LoadCurrentUserOutcome> {
    const outcome = await authorizedFetch((token) => authApi.me(token));
    if (outcome.kind === 'ok') {
      authStore.getState().updateUser(outcome.data);
      const session = await sessionStore.load();
      if (session) {
        await sessionStore.save({ ...session, user: outcome.data });
      }
      return 'ok';
    }
    if (outcome.kind === 'rejected') {
      await sessionStore.clear();
      authStore.getState().setSignedOut();
      return 'rejected';
    }
    if (outcome.kind === 'offline') return 'offline';
    return 'failed';
  };
}
