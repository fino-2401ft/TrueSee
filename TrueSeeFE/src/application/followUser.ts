import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { FollowsApi } from '../infrastructure/followsApi';
import type { PublicProfile } from '../domain/profile';

export type FollowUserOutcome =
  | { kind: 'ok'; profile: PublicProfile; isFollowing: boolean }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

export function createFollowUser(
  authorizedFetch: AuthorizedFetch,
  followsApi: FollowsApi,
) {
  return async function followUser(
    targetUserId: string,
  ): Promise<FollowUserOutcome> {
    const outcome = await authorizedFetch((token) =>
      followsApi.follow(token, targetUserId),
    );
    if (outcome.kind === 'ok') {
      return {
        kind: 'ok',
        profile: outcome.data.profile,
        isFollowing: outcome.data.isFollowing,
      };
    }
    if (outcome.kind === 'rejected') return { kind: 'rejected' };
    if (outcome.kind === 'offline') return { kind: 'offline' };
    return { kind: 'error', message: outcome.code ?? 'UNKNOWN' };
  };
}
