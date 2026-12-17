import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type {
  ChatUserPublic,
  ConversationPage,
  ConversationSummary,
} from '../domain/conversation';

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

export interface ConversationsApi {
  list(
    accessToken: string,
    opts?: { cursor?: string; q?: string; limit?: number },
  ): Promise<AuthApiResult<ConversationPage>>;
  get(
    accessToken: string,
    id: string,
  ): Promise<AuthApiResult<ConversationSummary>>;
  createDirect(
    accessToken: string,
    peerUserId: string,
  ): Promise<AuthApiResult<ConversationSummary>>;
  createGroup(
    accessToken: string,
    title: string,
    memberIds: string[],
  ): Promise<AuthApiResult<ConversationSummary>>;
  markRead(accessToken: string, id: string): Promise<AuthApiResult<void>>;
  eligiblePeers(accessToken: string): Promise<AuthApiResult<ChatUserPublic[]>>;
  transferOwnership(
    accessToken: string,
    id: string,
    newOwnerId: string,
  ): Promise<AuthApiResult<ConversationSummary>>;
  leave(
    accessToken: string,
    id: string,
    userId: string,
  ): Promise<AuthApiResult<void>>;
}

export function createConversationsApi(apiBaseUrl: string): ConversationsApi {
  const fetchImpl = globalThis.fetch.bind(globalThis);
  return {
    list(accessToken, opts) {
      const params = new URLSearchParams();
      if (opts?.cursor) params.set('cursor', opts.cursor);
      if (opts?.q) params.set('q', opts.q);
      if (opts?.limit) params.set('limit', String(opts.limit));
      const qs = params.toString();
      return requestJson<ConversationPage>(
        fetchImpl,
        `${apiBaseUrl}/conversations${qs ? `?${qs}` : ''}`,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    get(accessToken, id) {
      return requestJson<ConversationSummary>(
        fetchImpl,
        `${apiBaseUrl}/conversations/${id}`,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    createDirect(accessToken, peerUserId) {
      return requestJson<ConversationSummary>(
        fetchImpl,
        `${apiBaseUrl}/conversations`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ type: 'DIRECT', peerUserId }),
        },
      );
    },
    createGroup(accessToken, title, memberIds) {
      return requestJson<ConversationSummary>(
        fetchImpl,
        `${apiBaseUrl}/conversations`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ type: 'GROUP', title, memberIds }),
        },
      );
    },
    markRead(accessToken, id) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/conversations/${id}/read`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({}),
        },
      );
    },
    eligiblePeers(accessToken) {
      return requestJson<ChatUserPublic[]>(
        fetchImpl,
        `${apiBaseUrl}/conversations/eligible-peers`,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    transferOwnership(accessToken, id, newOwnerId) {
      return requestJson<ConversationSummary>(
        fetchImpl,
        `${apiBaseUrl}/conversations/${id}/transfer-ownership`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ newOwnerId }),
        },
      );
    },
    leave(accessToken, id, userId) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/conversations/${id}/members/${userId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
  };
}
