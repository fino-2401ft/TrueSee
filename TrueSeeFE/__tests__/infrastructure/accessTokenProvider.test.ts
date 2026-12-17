import { createAccessTokenProvider } from '../../src/infrastructure/authorizedFetch';
import type { AuthApi } from '../../src/infrastructure/authApi';
import type { StoredSession } from '../../src/domain/auth';

function setup(expiresInMs: number | null) {
  let session =
    expiresInMs === null
      ? null
      : ({
          accessToken: 'old',
          refreshToken: 'r1',
          accessExpiresAt: new Date(Date.now() + expiresInMs).toISOString(),
        } as StoredSession);
  const sessionStore = {
    load: () => Promise.resolve(session),
    save: (next: StoredSession) => {
      session = next;
      return Promise.resolve();
    },
    clear: () => {
      session = null;
      return Promise.resolve();
    },
  };
  const refresh = jest.fn().mockResolvedValue({
    ok: true,
    data: {
      accessToken: 'new',
      accessTokenExpiresAt: new Date(Date.now() + 900_000).toISOString(),
      refreshToken: 'r2',
      refreshTokenExpiresAt: new Date(Date.now() + 9_000_000).toISOString(),
    },
  });
  const authApi = { refresh } as unknown as AuthApi;
  return { get: createAccessTokenProvider({ authApi, sessionStore }), refresh };
}

describe('access token provider', () => {
  it('reuses a token that is still valid', async () => {
    const { get, refresh } = setup(600_000);
    await expect(get()).resolves.toBe('old');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('refreshes an expired token once for parallel callers', async () => {
    const { get, refresh } = setup(-1);
    await expect(Promise.all([get(), get()])).resolves.toEqual(['new', 'new']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('returns null when signed out', async () => {
    await expect(setup(null).get()).resolves.toBeNull();
  });
});
