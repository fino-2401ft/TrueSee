import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type { NotificationPage } from '../domain/notification';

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
    if (response.status === 204) return { ok: true, data: undefined as T };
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

export interface NotificationsApi {
  list(
    accessToken: string,
    opts?: { cursor?: string; limit?: number; unreadOnly?: boolean },
  ): Promise<AuthApiResult<NotificationPage>>;
  markRead(accessToken: string, id: string): Promise<AuthApiResult<void>>;
  markAllRead(accessToken: string): Promise<AuthApiResult<void>>;
}

export function createNotificationsApi(apiBaseUrl: string): NotificationsApi {
  const fetchImpl = globalThis.fetch.bind(globalThis);
  return {
    list(accessToken, opts) {
      const params = new URLSearchParams();
      if (opts?.cursor) params.set('cursor', opts.cursor);
      if (opts?.limit) params.set('limit', String(opts.limit));
      if (opts?.unreadOnly) params.set('unreadOnly', 'true');
      const qs = params.toString();
      return requestJson<NotificationPage>(
        fetchImpl,
        `${apiBaseUrl}/notifications${qs ? `?${qs}` : ''}`,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    markRead(accessToken, id) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/notifications/${id}/read`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    markAllRead(accessToken) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/notifications/read-all`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
  };
}
