import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'headers' | 'json'>>;

export interface UserSearchHit {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
}

export interface UserSearchPage {
  items: UserSearchHit[];
  nextCursor: string | null;
}

async function parseError(
  response: Pick<Response, 'status' | 'headers' | 'json'>,
): Promise<AuthApiError> {
  let code = 'UNKNOWN';
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    if (body.error?.code) code = body.error.code;
  } catch {
    // keep UNKNOWN
  }
  return { kind: 'api', status: response.status, code };
}

export function createUsersSearchApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): {
  search(
    accessToken: string,
    q: string,
    cursor?: string,
    limit?: number,
  ): Promise<AuthApiResult<UserSearchPage>>;
} {
  return {
    async search(accessToken, q, cursor, limit = 20) {
      const qs = new URLSearchParams({ q, limit: String(limit) });
      if (cursor) qs.set('cursor', cursor);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
      try {
        const response = await fetchImpl(`${apiBaseUrl}/users/search?${qs}`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          signal: controller.signal,
        });
        if (!response.ok)
          return { ok: false, error: await parseError(response) };
        return { ok: true, data: (await response.json()) as UserSearchPage };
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
    },
  };
}
