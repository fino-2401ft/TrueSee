import { createRecommendationsUseCases } from '../../src/application/recommendations';
import type { RecommendationsApi } from '../../src/infrastructure/recommendationsApi';
import type { AuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import type {
  RecommendedFeedPage,
  RecommendedUsersPage,
} from '../../src/domain/recommendation';

const SAMPLE_FEED: RecommendedFeedPage = {
  mode: 'hybrid',
  nextOffset: null,
  items: [],
};

const SAMPLE_USERS: RecommendedUsersPage = {
  items: [
    {
      id: 'u-2',
      username: 'kenji',
      displayName: 'Kenji S.',
      avatarUrl: null,
      bio: null,
      category: 'Security',
      location: 'Da Nang',
      isVerified: false,
      mutualCount: 2,
      score: 0.72,
      reason: '2 mutual connections',
    },
  ],
};

function makeApi() {
  const feed = jest.fn().mockResolvedValue({ ok: true, data: SAMPLE_FEED });
  const users = jest.fn().mockResolvedValue({ ok: true, data: SAMPLE_USERS });
  const api: RecommendationsApi = { feed, users };
  return { api, feed, users };
}

describe('createRecommendationsUseCases', () => {
  it('returns ranked feed and suggested users on ok outcome', async () => {
    const { api, feed, users } = makeApi();
    const authFetch: AuthorizedFetch = async (fn) => {
      const res = await fn('tok');
      if (res.ok) return { kind: 'ok', data: res.data };
      return { kind: 'failed', status: 500, code: 'INTERNAL_ERROR' };
    };
    const uc = createRecommendationsUseCases(authFetch, api);

    const feedOut = await uc.loadFeed({ limit: 15, offset: 0 });
    const usersOut = await uc.loadSuggestedUsers(5);

    expect(feedOut).toEqual({ kind: 'ok', data: SAMPLE_FEED });
    expect(usersOut).toEqual({ kind: 'ok', data: SAMPLE_USERS });
    expect(feed).toHaveBeenCalledWith('tok', { limit: 15, offset: 0 });
    expect(users).toHaveBeenCalledWith('tok', 5);
  });

  it('maps offline, rejected, and api error outcomes cleanly', async () => {
    const { api } = makeApi();

    const offlineUc = createRecommendationsUseCases(
      () => Promise.resolve({ kind: 'offline' }),
      api,
    );
    expect(await offlineUc.loadFeed()).toEqual({ kind: 'offline' });
    expect(await offlineUc.loadSuggestedUsers()).toEqual({ kind: 'offline' });

    const rejectedUc = createRecommendationsUseCases(
      () => Promise.resolve({ kind: 'rejected' }),
      api,
    );
    expect(await rejectedUc.loadFeed()).toEqual({ kind: 'rejected' });

    const errorUc = createRecommendationsUseCases(
      () =>
        Promise.resolve({
          kind: 'failed',
          status: 500,
          code: 'INTERNAL_ERROR',
        }),
      api,
    );
    expect(await errorUc.loadSuggestedUsers()).toEqual({
      kind: 'error',
      message: 'INTERNAL_ERROR',
    });
  });
});
