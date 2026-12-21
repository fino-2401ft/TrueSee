import type { AuthUser } from '../domain/auth';

export const AUTH_TIMEOUT_MS = 10_000;

export interface TokenPair {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  /** Web only: whose session the refresh cookie belongs to. */
  userId?: string;
}

export interface AuthResponse {
  user: AuthUser;
  tokens: TokenPair;
}

export type AuthApiError =
  | { kind: 'api'; status: number; code: string; retryAfterSeconds?: number }
  | { kind: 'network' }
  | { kind: 'timeout' };

export type AuthApiResult<T> =
  { ok: true; data: T } | { ok: false; error: AuthApiError };

export interface AuthApi {
  register(
    email: string,
    password: string,
  ): Promise<AuthApiResult<AuthResponse>>;
  login(email: string, password: string): Promise<AuthApiResult<AuthResponse>>;
  refresh(refreshToken: string): Promise<AuthApiResult<TokenPair>>;
  logout(accessToken: string): Promise<AuthApiResult<void>>;
  me(accessToken: string): Promise<AuthApiResult<AuthUser>>;
}

export type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'headers' | 'json' | 'text'>>;

async function parseError(
  response: Pick<Response, 'status' | 'headers' | 'json'>,
): Promise<AuthApiError> {
  let code = 'UNKNOWN';
  try {
    const body = (await response.json()) as {
      error?: { code?: string };
    };
    if (body.error?.code) code = body.error.code;
  } catch {
    // keep UNKNOWN
  }
  const retryRaw = response.headers.get('Retry-After');
  const retryAfterSeconds = retryRaw
    ? Number.parseInt(retryRaw, 10)
    : undefined;
  return {
    kind: 'api',
    status: response.status,
    code,
    retryAfterSeconds: Number.isFinite(retryAfterSeconds)
      ? retryAfterSeconds
      : undefined,
  };
}

export async function requestJson<T>(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
): Promise<AuthApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (response.status === 204) {
      return { ok: true, data: undefined as T };
    }
    if (!response.ok) {
      return { ok: false, error: await parseError(response) };
    }
    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      error: controller.signal.aborted
        ? { kind: 'timeout' }
        : { kind: 'network' },
    };
  } finally {
    clearTimeout(timer);
  }
}

export function createAuthApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): AuthApi {
  return {
    register(email, password) {
      return requestJson<AuthResponse>(
        fetchImpl,
        `${apiBaseUrl}/auth/register`,
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        },
      );
    },
    login(email, password) {
      return requestJson<AuthResponse>(fetchImpl, `${apiBaseUrl}/auth/login`, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },
    refresh(refreshToken) {
      return requestJson<TokenPair>(fetchImpl, `${apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    },
    logout(accessToken) {
      return requestJson<void>(fetchImpl, `${apiBaseUrl}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
    me(accessToken) {
      return requestJson<AuthUser>(fetchImpl, `${apiBaseUrl}/auth/me`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
  };
}
