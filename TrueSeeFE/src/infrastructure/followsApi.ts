import type { AuthApiResult } from './authApi';
import type { FollowListPage } from '../domain/follow';
import type { PublicProfile } from '../domain/profile';
import { AUTH_TIMEOUT_MS } from './authApi';

interface FollowActionResponse {
  isFollowing: boolean;
  profile: PublicProfile;
}

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'json'>>;

async function parseError(
  response: Pick<Response, 'status' | 'json'>,
): Promise<Extract<AuthApiResult<never>, { ok: false }>['error']> {
  let code = 'UNKNOWN';
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    if (body.error?.code) code = body.error.code;
  } catch {
    // keep UNKNOWN
  }
  return { kind: 'api', status: response.status, code };
}

async function requestJson<T>(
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
    if (!response.ok) return { ok: false, error: await parseError(response) };
    return { ok: true, data: (await response.json()) as T };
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

export interface FollowsApi {
  follow(
    accessToken: string,
    targetUserId: string,
  ): Promise<AuthApiResult<FollowActionResponse>>;
  unfollow(
    accessToken: string,
    targetUserId: string,
  ): Promise<AuthApiResult<FollowActionResponse>>;
  listFollowers(
    accessToken: string,
    targetUserId: string,
    cursor?: string,
    limit?: number,
  ): Promise<AuthApiResult<FollowListPage>>;
  listFollowing(
    accessToken: string,
    targetUserId: string,
    cursor?: string,
    limit?: number,
  ): Promise<AuthApiResult<FollowListPage>>;
}

function withQuery(path: string, cursor?: string, limit = 20): string {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  params.set('limit', String(limit));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function createFollowsApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): FollowsApi {
  return {
    follow(accessToken, targetUserId) {
      return requestJson<FollowActionResponse>(
        fetchImpl,
        `${apiBaseUrl}/users/${targetUserId}/follow`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    unfollow(accessToken, targetUserId) {
      return requestJson<FollowActionResponse>(
        fetchImpl,
        `${apiBaseUrl}/users/${targetUserId}/follow`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    listFollowers(accessToken, targetUserId, cursor, limit) {
      return requestJson<FollowListPage>(
        fetchImpl,
        `${apiBaseUrl}${withQuery(`/users/${targetUserId}/followers`, cursor, limit)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    listFollowing(accessToken, targetUserId, cursor, limit) {
      return requestJson<FollowListPage>(
        fetchImpl,
        `${apiBaseUrl}${withQuery(`/users/${targetUserId}/following`, cursor, limit)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
  };
}
