import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type {
  ChatMessage,
  MessagePage,
  SendMessageInput,
} from '../domain/message';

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

export interface MessagesApi {
  list(
    accessToken: string,
    conversationId: string,
    opts?: { cursor?: string; limit?: number },
  ): Promise<AuthApiResult<MessagePage>>;
  send(
    accessToken: string,
    conversationId: string,
    input: SendMessageInput,
  ): Promise<AuthApiResult<ChatMessage>>;
  sync(
    accessToken: string,
    opts?: { since?: string; cursor?: string },
  ): Promise<AuthApiResult<MessagePage>>;
  ackDelivered(
    accessToken: string,
    messageId: string,
  ): Promise<AuthApiResult<void>>;
}

export function createMessagesApi(apiBaseUrl: string): MessagesApi {
  const fetchImpl = globalThis.fetch.bind(globalThis);
  return {
    list(accessToken, conversationId, opts) {
      const params = new URLSearchParams();
      if (opts?.cursor) params.set('cursor', opts.cursor);
      if (opts?.limit) params.set('limit', String(opts.limit));
      const qs = params.toString();
      return requestJson<MessagePage>(
        fetchImpl,
        `${apiBaseUrl}/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    send(accessToken, conversationId, input) {
      return requestJson<ChatMessage>(
        fetchImpl,
        `${apiBaseUrl}/conversations/${conversationId}/messages`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify(input),
        },
      );
    },
    sync(accessToken, opts) {
      const params = new URLSearchParams();
      if (opts?.since) params.set('since', opts.since);
      if (opts?.cursor) params.set('cursor', opts.cursor);
      const qs = params.toString();
      return requestJson<MessagePage>(
        fetchImpl,
        `${apiBaseUrl}/messages/sync${qs ? `?${qs}` : ''}`,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    ackDelivered(accessToken, messageId) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/messages/${messageId}/delivered`,
        { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
  };
}
