import type { AuthUser, StoredSession } from '../domain/auth';
import {
  createAuthApi,
  requestJson,
  type AuthApi,
  type AuthApiResult,
  type FetchLike,
  type TokenPair,
} from './authApi';

interface WebAuthResponse {
  user: AuthUser;
  tokens: Pick<TokenPair, 'accessToken' | 'accessTokenExpiresAt'>;
}

export interface WebAuthApi extends AuthApi {
  /** Continues the session of the refresh cookie after a page load. */
  restore(): Promise<StoredSession | null>;
}

/** Not a secret: only says that the server has not confirmed a sign-out. */
const SIGN_OUT_PENDING_KEY = 'truesee.signOutPending';

/** The refresh token is in a cookie that scripts cannot read. */
function toTokenPair(tokens: WebAuthResponse['tokens']): TokenPair {
  return { ...tokens, refreshToken: '', refreshTokenExpiresAt: '' };
}

export function createWebAuthApi(
  apiBaseUrl: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  fetchImpl: FetchLike = fetch,
): WebAuthApi {
  function post<T>(
    path: string,
    body: object,
    headers?: Record<string, string>,
  ): Promise<AuthApiResult<T>> {
    return requestJson<T>(fetchImpl, `${apiBaseUrl}/auth/web/${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-TrueSee-Web': '1', ...headers },
      body: JSON.stringify(body),
    });
  }

  async function start(path: string, email: string, password: string) {
    const result = await post<WebAuthResponse>(path, { email, password });
    if (!result.ok) return result;
    storage.removeItem(SIGN_OUT_PENDING_KEY);
    const { user, tokens } = result.data;
    return { ok: true as const, data: { user, tokens: toTokenPair(tokens) } };
  }

  async function logout(accessToken: string): Promise<AuthApiResult<void>> {
    storage.setItem(SIGN_OUT_PENDING_KEY, '1');
    const result = await post<void>(
      'logout',
      {},
      { Authorization: `Bearer ${accessToken}` },
    );
    if (result.ok) storage.removeItem(SIGN_OUT_PENDING_KEY);
    return result;
  }

  const mobileApi = createAuthApi(apiBaseUrl, fetchImpl);

  return {
    register: (email, password) => start('register', email, password),
    login: (email, password) => start('login', email, password),
    async refresh() {
      const result = await post<WebAuthResponse>('refresh', {});
      if (!result.ok) return result;
      const { user, tokens } = result.data;
      return { ok: true, data: { ...toTokenPair(tokens), userId: user.id } };
    },
    logout,
    me: (accessToken) => mobileApi.me(accessToken),
    async restore() {
      const result = await post<WebAuthResponse>('refresh', {});
      if (!result.ok) return null;
      const { user, tokens } = result.data;
      // The member signed out while the server could not be reached.
      if (storage.getItem(SIGN_OUT_PENDING_KEY)) {
        await logout(tokens.accessToken);
        return null;
      }
      return {
        accessToken: tokens.accessToken,
        accessExpiresAt: tokens.accessTokenExpiresAt,
        refreshToken: '',
        refreshExpiresAt: '',
        user,
      };
    },
  };
}
