import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { UsersApi } from '../infrastructure/usersApi';
import type { PublicProfile } from '../domain/profile';

export type LoadUserProfileByIdOutcome =
  | { kind: 'ok'; profile: PublicProfile }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

export function createLoadUserProfileById(
  authorizedFetch: AuthorizedFetch,
  usersApi: UsersApi,
) {
  return async function loadUserProfileById(
    id: string,
  ): Promise<LoadUserProfileByIdOutcome> {
    const outcome = await authorizedFetch((token) =>
      usersApi.getById(token, id),
    );
    if (outcome.kind === 'ok') return { kind: 'ok', profile: outcome.data };
    if (outcome.kind === 'rejected') return { kind: 'rejected' };
    if (outcome.kind === 'offline') return { kind: 'offline' };
    return { kind: 'error', message: outcome.code ?? 'UNKNOWN' };
  };
}
