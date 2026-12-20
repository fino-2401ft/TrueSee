import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { RecommendationsApi } from '../infrastructure/recommendationsApi';
import type {
  RecommendedFeedPage,
  RecommendedUsersPage,
} from '../domain/recommendation';

export type RecommendationOutcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

function mapOutcome<T>(
  result:
    | { kind: 'ok'; data: T }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'failed'; code?: string },
  fallback: string,
): RecommendationOutcome<T> {
  if (result.kind === 'ok') return { kind: 'ok', data: result.data };
  if (result.kind === 'rejected') return { kind: 'rejected' };
  if (result.kind === 'offline') return { kind: 'offline' };
  return { kind: 'error', message: result.code ?? fallback };
}

export function createRecommendationsUseCases(
  authorizedFetch: AuthorizedFetch,
  recommendationsApi: RecommendationsApi,
) {
  return {
    async loadFeed(opts?: {
      limit?: number;
      offset?: number;
    }): Promise<RecommendationOutcome<RecommendedFeedPage>> {
      const result = await authorizedFetch((token) =>
        recommendationsApi.feed(token, opts),
      );
      return mapOutcome(result, 'Could not load recommendations.');
    },
    async loadSuggestedUsers(
      limit?: number,
    ): Promise<RecommendationOutcome<RecommendedUsersPage>> {
      const result = await authorizedFetch((token) =>
        recommendationsApi.users(token, limit),
      );
      return mapOutcome(result, 'Could not load suggested users.');
    },
  };
}
