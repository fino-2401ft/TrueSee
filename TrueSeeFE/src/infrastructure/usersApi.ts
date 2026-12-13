import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type { PublicProfile } from '../domain/profile';
import type { AuthUser } from '../domain/auth';
import type { ProfileSharePage } from '../domain/notification';

export interface PatchProfileBody {
  username?: string;
  displayName?: string;
  bio?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  category?: string | null;
  location?: string | null;
  website?: string | null;
  work?: string | null;
}

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'headers' | 'json' | 'text'>>;

function getFallbackApiBaseUrl(apiBaseUrl: string): string | undefined {
  try {
    const url = new URL(apiBaseUrl);
    if (url.hostname === '127.0.0.1') return undefined;
    url.hostname = '127.0.0.1';
    return url.toString();
  } catch {
    return undefined;
  }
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
    if (!response.ok) {
      return { ok: false, error: await parseError(response) };
    }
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

async function requestJsonWithFallback<T>(
  fetchImpl: FetchLike,
  primaryUrl: string,
  fallbackUrl: string | undefined,
  init: RequestInit,
): Promise<AuthApiResult<T>> {
  const primary = await requestJson<T>(fetchImpl, primaryUrl, init);
  if (primary.ok) return primary;

  if (
    (primary.error.kind === 'network' || primary.error.kind === 'timeout') &&
    fallbackUrl
  ) {
    return requestJson<T>(fetchImpl, fallbackUrl, init);
  }

  return primary;
}

export function profileToAuthUser(
  profile: PublicProfile,
  email: string,
): AuthUser {
  return {
    id: profile.id,
    email,
    username: profile.username,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    coverUrl: profile.coverUrl,
    bio: profile.bio,
    category: profile.category,
    location: profile.location,
    website: profile.website,
    work: profile.work,
    isVerified: profile.isVerified,
    createdAt: profile.createdAt,
    postsCount: profile.postsCount,
    followerCount: profile.followerCount,
    followingCount: profile.followingCount,
  };
}

export interface UsersApi {
  patchMe(
    accessToken: string,
    body: PatchProfileBody,
  ): Promise<AuthApiResult<PublicProfile>>;
  getById(
    accessToken: string,
    id: string,
  ): Promise<AuthApiResult<PublicProfile>>;
  listShares(
    accessToken: string,
    id: string,
    cursor?: string,
    limit?: number,
  ): Promise<AuthApiResult<ProfileSharePage>>;
}

export function createUsersApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): UsersApi {
  const fallbackBaseUrl = getFallbackApiBaseUrl(apiBaseUrl);
  return {
    patchMe(accessToken, body) {
      const primaryUrl = `${apiBaseUrl}/users/me`;
      const fallbackUrl = fallbackBaseUrl
        ? `${fallbackBaseUrl}/users/me`
        : undefined;

      return requestJsonWithFallback<PublicProfile>(
        fetchImpl,
        primaryUrl,
        fallbackUrl,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify(body),
        },
      );
    },
    getById(accessToken, id) {
      const primaryUrl = `${apiBaseUrl}/users/${id}`;
      const fallbackUrl = fallbackBaseUrl
        ? `${fallbackBaseUrl}/users/${id}`
        : undefined;

      return requestJsonWithFallback<PublicProfile>(
        fetchImpl,
        primaryUrl,
        fallbackUrl,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    listShares(accessToken, id, cursor, limit = 20) {
      const qs = new URLSearchParams();
      if (cursor) qs.set('cursor', cursor);
      qs.set('limit', String(limit));
      const path = `/users/${id}/shares?${qs.toString()}`;
      const primaryUrl = `${apiBaseUrl}${path}`;
      const fallbackUrl = fallbackBaseUrl
        ? `${fallbackBaseUrl}${path}`
        : undefined;
      return requestJsonWithFallback<ProfileSharePage>(
        fetchImpl,
        primaryUrl,
        fallbackUrl,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
  };
}
