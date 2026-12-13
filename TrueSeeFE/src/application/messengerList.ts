import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { ConversationsApi } from '../infrastructure/conversationsApi';
import type {
  ConversationPage,
  ConversationSummary,
  ChatUserPublic,
} from '../domain/conversation';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;

export function createMessengerListUseCases(
  authorizedFetch: AuthFetch,
  conversationsApi: ConversationsApi,
) {
  return {
    async list(opts?: {
      cursor?: string;
      q?: string;
    }): Promise<
      | { kind: 'ok'; data: ConversationPage }
      | { kind: 'rejected' }
      | { kind: 'offline' }
      | { kind: 'error'; message: string }
    > {
      const result = await authorizedFetch((token) =>
        conversationsApi.list(token, opts),
      );
      if (result.kind === 'ok') return { kind: 'ok', data: result.data };
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'offline') return { kind: 'offline' };
      return {
        kind: 'error',
        message: result.code ?? 'Could not load conversations.',
      };
    },

    async get(
      id: string,
    ): Promise<
      | { kind: 'ok'; data: ConversationSummary }
      | { kind: 'rejected' }
      | { kind: 'offline' }
      | { kind: 'error'; message: string }
    > {
      const result = await authorizedFetch((token) =>
        conversationsApi.get(token, id),
      );
      if (result.kind === 'ok') return { kind: 'ok', data: result.data };
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'offline') return { kind: 'offline' };
      return {
        kind: 'error',
        message: result.code ?? 'Could not load conversation.',
      };
    },

    async markRead(id: string): Promise<void> {
      await authorizedFetch((token) => conversationsApi.markRead(token, id));
    },

    async createDirect(
      peerUserId: string,
    ): Promise<
      | { kind: 'ok'; data: ConversationSummary }
      | { kind: 'rejected' }
      | { kind: 'offline' }
      | { kind: 'error'; message: string; code?: string }
    > {
      const result = await authorizedFetch((token) =>
        conversationsApi.createDirect(token, peerUserId),
      );
      if (result.kind === 'ok') return { kind: 'ok', data: result.data };
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'offline') return { kind: 'offline' };
      return {
        kind: 'error',
        message: result.code ?? 'Could not start chat.',
        code: result.code,
      };
    },

    async createGroup(
      title: string,
      memberIds: string[],
    ): Promise<
      | { kind: 'ok'; data: ConversationSummary }
      | { kind: 'rejected' }
      | { kind: 'offline' }
      | { kind: 'error'; message: string; code?: string }
    > {
      const result = await authorizedFetch((token) =>
        conversationsApi.createGroup(token, title, memberIds),
      );
      if (result.kind === 'ok') return { kind: 'ok', data: result.data };
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'offline') return { kind: 'offline' };
      return {
        kind: 'error',
        message: result.code ?? 'Could not create group.',
        code: result.code,
      };
    },

    async eligiblePeers(): Promise<
      | { kind: 'ok'; data: ChatUserPublic[] }
      | { kind: 'rejected' }
      | { kind: 'offline' }
      | { kind: 'error'; message: string }
    > {
      const result = await authorizedFetch((token) =>
        conversationsApi.eligiblePeers(token),
      );
      if (result.kind === 'ok') return { kind: 'ok', data: result.data };
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'offline') return { kind: 'offline' };
      return { kind: 'error', message: result.code ?? 'Could not load peers.' };
    },
  };
}
