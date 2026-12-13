import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type {
  CallMediaType,
  CallPage,
  CallRecord,
  CallTokenPayload,
} from '../domain/call';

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

function authHeaders(accessToken: string): HeadersInit {
  return { Authorization: `Bearer ${accessToken}` };
}

export type CallsApi = ReturnType<typeof createCallsApi>;

export function createCallsApi(apiBaseUrl: string) {
  return {
    start(
      accessToken: string,
      body: { conversationId: string; mediaType: CallMediaType },
    ): Promise<AuthApiResult<CallTokenPayload>> {
      return requestJson(fetch, `${apiBaseUrl}/calls`, {
        method: 'POST',
        headers: authHeaders(accessToken),
        body: JSON.stringify(body),
      });
    },

    list(
      accessToken: string,
      opts: { conversationId: string; cursor?: string; limit?: number },
    ): Promise<AuthApiResult<CallPage>> {
      const params = new URLSearchParams();
      params.set('conversationId', opts.conversationId);
      if (opts.cursor) params.set('cursor', opts.cursor);
      if (opts.limit != null) params.set('limit', String(opts.limit));
      return requestJson(fetch, `${apiBaseUrl}/calls?${params.toString()}`, {
        method: 'GET',
        headers: authHeaders(accessToken),
      });
    },

    accept(
      accessToken: string,
      callId: string,
    ): Promise<AuthApiResult<CallTokenPayload>> {
      return requestJson(fetch, `${apiBaseUrl}/calls/${callId}/accept`, {
        method: 'POST',
        headers: authHeaders(accessToken),
      });
    },

    reject(
      accessToken: string,
      callId: string,
    ): Promise<AuthApiResult<CallRecord>> {
      return requestJson(fetch, `${apiBaseUrl}/calls/${callId}/reject`, {
        method: 'POST',
        headers: authHeaders(accessToken),
      });
    },

    end(
      accessToken: string,
      callId: string,
    ): Promise<AuthApiResult<CallRecord>> {
      return requestJson(fetch, `${apiBaseUrl}/calls/${callId}/end`, {
        method: 'POST',
        headers: authHeaders(accessToken),
      });
    },

    connected(
      accessToken: string,
      callId: string,
    ): Promise<AuthApiResult<CallRecord>> {
      return requestJson(fetch, `${apiBaseUrl}/calls/${callId}/connected`, {
        method: 'POST',
        headers: authHeaders(accessToken),
      });
    },

    token(
      accessToken: string,
      callId: string,
    ): Promise<AuthApiResult<CallTokenPayload>> {
      return requestJson(fetch, `${apiBaseUrl}/calls/${callId}/token`, {
        method: 'GET',
        headers: authHeaders(accessToken),
      });
    },
  };
}
