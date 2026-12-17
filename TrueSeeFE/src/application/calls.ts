import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { CallsApi } from '../infrastructure/callsApi';
import type {
  CallMediaType,
  CallPage,
  CallRecord,
  CallTokenPayload,
} from '../domain/call';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;

type CallOutcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string; code?: string };

function messageForCode(code: string | undefined, fallback: string): string {
  switch (code) {
    case 'CALLS_NOT_CONFIGURED':
      return 'Calling is not configured on this server.';
    case 'CALL_PEER_UNAVAILABLE':
      return 'Peer is unavailable.';
    case 'CALL_BUSY':
      return 'You or this person is already in a call.';
    case 'CALL_NOT_DIRECT':
      return 'Calls are only available in direct chats.';
    case 'CALL_INVALID_STATE':
    case 'CALL_NOT_FOUND':
      return 'This call has already ended.';
    default:
      return code ?? fallback;
  }
}

function mapResult<T>(
  result:
    | { kind: 'ok'; data: T }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'failed'; code?: string },
  fallback: string,
): CallOutcome<T> {
  if (result.kind === 'ok') return { kind: 'ok', data: result.data };
  if (result.kind === 'rejected') return { kind: 'rejected' };
  if (result.kind === 'offline') return { kind: 'offline' };
  return {
    kind: 'error',
    message: messageForCode(result.code, fallback),
    code: result.code,
  };
}

export function createCallsUseCases(
  authorizedFetch: AuthFetch,
  callsApi: CallsApi,
) {
  return {
    async start(
      conversationId: string,
      mediaType: CallMediaType,
    ): Promise<CallOutcome<CallTokenPayload>> {
      const result = await authorizedFetch((token) =>
        callsApi.start(token, { conversationId, mediaType }),
      );
      return mapResult(result, 'Could not start call.');
    },

    async accept(callId: string): Promise<CallOutcome<CallTokenPayload>> {
      const result = await authorizedFetch((token) =>
        callsApi.accept(token, callId),
      );
      return mapResult(result, 'Could not accept call.');
    },

    async reject(callId: string): Promise<CallOutcome<CallRecord>> {
      const result = await authorizedFetch((token) =>
        callsApi.reject(token, callId),
      );
      return mapResult(result, 'Could not reject call.');
    },

    async end(callId: string): Promise<CallOutcome<CallRecord>> {
      const result = await authorizedFetch((token) =>
        callsApi.end(token, callId),
      );
      return mapResult(result, 'Could not end call.');
    },

    async markConnected(callId: string): Promise<CallOutcome<CallRecord>> {
      const result = await authorizedFetch((token) =>
        callsApi.connected(token, callId),
      );
      return mapResult(result, 'Could not mark connected.');
    },

    async list(opts: {
      conversationId: string;
      cursor?: string;
    }): Promise<CallOutcome<CallPage>> {
      const result = await authorizedFetch((token) =>
        callsApi.list(token, opts),
      );
      return mapResult(result, 'Could not load call history.');
    },
  };
}
