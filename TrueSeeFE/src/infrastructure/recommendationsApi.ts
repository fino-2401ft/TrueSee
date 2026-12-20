import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type {
  RecommendedFeedPage,
  RecommendedUsersPage,
} from '../domain/recommendation';

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'headers' | 'json'>>;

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
  accessToken: string,
): Promise<AuthApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      signal: controller.signal,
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

export interface RecommendationsApi {
  feed(
    accessToken: string,
    opts?: { limit?: number; offset?: number },
  ): Promise<AuthApiResult<RecommendedFeedPage>>;
  users(
    accessToken: string,
    limit?: number,
  ): Promise<AuthApiResult<RecommendedUsersPage>>;
}

export function createRecommendationsApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): RecommendationsApi {
  return {
    feed(accessToken, opts = {}) {
      const qs = new URLSearchParams({
        limit: String(opts.limit ?? 20),
        offset: String(opts.offset ?? 0),
      });
      return requestJson<RecommendedFeedPage>(
        fetchImpl,
        `${apiBaseUrl}/recommendations/feed?${qs}`,
        accessToken,
      );
    },
    users(accessToken, limit = 10) {
      const qs = new URLSearchParams({ limit: String(limit) });
      return requestJson<RecommendedUsersPage>(
        fetchImpl,
        `${apiBaseUrl}/recommendations/users?${qs}`,
        accessToken,
      );
    },
  };
}
