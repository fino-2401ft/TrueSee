import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { FollowsApi } from '../infrastructure/followsApi';
import type { FollowListPage } from '../domain/follow';

export type ListFollowingOutcome =
  | { kind: 'ok'; page: FollowListPage }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

export function createListFollowing(
  authorizedFetch: AuthorizedFetch,
  followsApi: FollowsApi,
) {
  return async function listFollowing(
    targetUserId: string,
    cursor?: string,
    limit = 20,
  ): Promise<ListFollowingOutcome> {
    const outcome = await authorizedFetch((token) =>
      followsApi.listFollowing(token, targetUserId, cursor, limit),
    );
    if (outcome.kind === 'ok') return { kind: 'ok', page: outcome.data };
    if (outcome.kind === 'rejected') return { kind: 'rejected' };
    if (outcome.kind === 'offline') return { kind: 'offline' };
    return { kind: 'error', message: outcome.code ?? 'UNKNOWN' };
  };
}
