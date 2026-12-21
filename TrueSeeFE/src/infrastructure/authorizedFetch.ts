import type { AuthApi, AuthApiResult, TokenPair } from './authApi';
import type { SessionStore } from './secureSessionStore';
import type { StoredSession } from '../domain/auth';

export type AuthorizedOutcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'failed'; code?: string; status?: number };

interface AuthorizedFetchDeps {
  authApi: AuthApi;
  sessionStore: SessionStore;
}

let refreshInFlight: Promise<StoredSession | null> | null = null;

async function rotateSession(
  deps: AuthorizedFetchDeps,
  session: StoredSession,
): Promise<StoredSession | null> {
  // Another browser tab may have refreshed while this one waited.
  const current = await deps.sessionStore.load();
  if (!current) return null;
  if (current.accessToken !== session.accessToken) return current;

  const result = await deps.authApi.refresh(session.refreshToken);
  if (!result.ok) {
    if (result.error.kind === 'api' && result.error.status === 401) {
      await deps.sessionStore.clear();
      return null;
    }
    return null;
  }
  const tokens: TokenPair = result.data;
  if (tokens.userId && tokens.userId !== session.user.id) {
    await deps.sessionStore.clear();
    return null;
  }
  const next: StoredSession = {
    ...session,
    accessToken: tokens.accessToken,
    accessExpiresAt: tokens.accessTokenExpiresAt,
    refreshToken: tokens.refreshToken,
    refreshExpiresAt: tokens.refreshTokenExpiresAt,
  };
  await deps.sessionStore.save(next);
  return next;
}

function singleFlightRefresh(
  deps: AuthorizedFetchDeps,
  session: StoredSession,
): Promise<StoredSession | null> {
  if (!refreshInFlight) {
    const rotate = () => rotateSession(deps, session);
    const { sessionStore } = deps;
    refreshInFlight = (
      sessionStore.exclusive ? sessionStore.exclusive(rotate) : rotate()
    ).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

function mapFailure(
  error: Extract<AuthApiResult<unknown>, { ok: false }>['error'],
): AuthorizedOutcome<never> {
  if (error.kind === 'network' || error.kind === 'timeout') {
    return { kind: 'offline' };
  }
  if (error.status === 401) return { kind: 'rejected' };
  return { kind: 'failed', code: error.code, status: error.status };
}

export function createAuthorizedFetch(deps: AuthorizedFetchDeps) {
  return async function authorizedFetch<T>(
    call: (accessToken: string) => Promise<AuthApiResult<T>>,
  ): Promise<AuthorizedOutcome<T>> {
    const session = await deps.sessionStore.load();
    if (!session) return { kind: 'rejected' };

    const first = await call(session.accessToken);
    if (first.ok) return { kind: 'ok', data: first.data };

    if (first.error.kind !== 'api' || first.error.status !== 401) {
      return mapFailure(first.error);
    }

    const rotated = await singleFlightRefresh(deps, session);
    if (!rotated) {
      // Distinguishes refresh network failure (session still local) vs hard reject.
      const stillThere = await deps.sessionStore.load();
      return stillThere ? { kind: 'offline' } : { kind: 'rejected' };
    }

    const second = await call(rotated.accessToken);
    if (second.ok) return { kind: 'ok', data: second.data };
    return mapFailure(second.error);
  };
}

/** Refresh this long before expiry, so the token survives the round trip. */
const EXPIRY_MARGIN_MS = 30_000;

/** Returns an access token that is still valid, refreshing it when needed. */
export function createAccessTokenProvider(
  deps: AuthorizedFetchDeps,
): () => Promise<string | null> {
  return async () => {
    const session = await deps.sessionStore.load();
    if (!session) return null;
    const expiresAt = new Date(session.accessExpiresAt).getTime();
    if (expiresAt - Date.now() > EXPIRY_MARGIN_MS) return session.accessToken;
    const rotated = await singleFlightRefresh(deps, session);
    return rotated?.accessToken ?? null;
  };
}

export type AuthorizedFetch = ReturnType<typeof createAuthorizedFetch>;
