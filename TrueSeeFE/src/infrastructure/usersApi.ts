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
  return {
    patchMe(accessToken, body) {
      const url = `${apiBaseUrl}/users/me`;

      return requestJson<PublicProfile>(fetchImpl, url, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(body),
      });
    },
    getById(accessToken, id) {
      const url = `${apiBaseUrl}/users/${id}`;

      return requestJson<PublicProfile>(fetchImpl, url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
    listShares(accessToken, id, cursor, limit = 20) {
      const qs = new URLSearchParams();
      if (cursor) qs.set('cursor', cursor);
      qs.set('limit', String(limit));
      const path = `/users/${id}/shares?${qs.toString()}`;
      const url = `${apiBaseUrl}${path}`;
      return requestJson<ProfileSharePage>(fetchImpl, url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
  };
}
