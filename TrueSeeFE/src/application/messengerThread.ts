import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { MessagesApi } from '../infrastructure/messagesApi';
import type { ChatSocketClient } from '../infrastructure/chatSocket';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import {
  deriveLocalStatus,
  THREAD_PAGE_SIZE,
  type ChatMessage,
  type SendMessageInput,
} from '../domain/message';
import type { Connectivity } from './connectivity';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;

export type SendOutcome =
  | { kind: 'ok'; data: ChatMessage }
  | { kind: 'queued'; data: ChatMessage }
  | { kind: 'rejected' }
  | { kind: 'error'; message: string; data?: ChatMessage };

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createMessengerThreadUseCases(
  authorizedFetch: AuthFetch,
  messagesApi: MessagesApi,
  chatSocket: ChatSocketClient,
  sqlite: SqliteMessengerStore,
  getUserId: () => string | null,
  connectivity: Connectivity,
) {
  async function enqueueSend(
    userId: string,
    conversationId: string,
    input: SendMessageInput,
  ): Promise<void> {
    await sqlite.enqueue({
      id: uuid(),
      userId,
      opType: 'MESSAGE_SEND',
      payloadJson: JSON.stringify({ conversationId, input }),
      status: 'pending',
      attempts: 0,
      nextAttemptAt: null,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Stores the message locally, then sends it now or queues it when there is
   * no connection. A refused send comes back with the message marked failed.
   */
  async function deliver(
    conversationId: string,
    input: SendMessageInput,
    createdAt: string = new Date().toISOString(),
  ): Promise<SendOutcome> {
    const userId = getUserId();
    if (!userId) return { kind: 'rejected' };
    const optimistic: ChatMessage = {
      id: input.clientMessageId,
      conversationId,
      senderId: userId,
      clientMessageId: input.clientMessageId,
      kind: input.kind,
      body: input.body ?? null,
      media: input.media ?? [],
      createdAt,
      localStatus: 'sending',
    };
    await sqlite.upsertLocalMessage(userId, {
      id: optimistic.id,
      conversationId,
      senderId: userId,
      clientMessageId: input.clientMessageId,
      kind: input.kind,
      body: optimistic.body,
      createdAt,
      payloadJson: JSON.stringify(optimistic),
      syncStatus: 'sending',
    });

    if (!(await connectivity.isOnline())) {
      await enqueueSend(userId, conversationId, input);
      return { kind: 'queued', data: optimistic };
    }

    const result = await authorizedFetch((token) =>
      messagesApi.send(token, conversationId, input),
    );
    if (result.kind === 'ok') {
      const sent = { ...result.data, localStatus: 'sent' as const };
      await sqlite.upsertLocalMessage(userId, {
        id: sent.id,
        conversationId,
        senderId: userId,
        clientMessageId: input.clientMessageId,
        kind: sent.kind,
        body: sent.body,
        createdAt: sent.createdAt,
        payloadJson: JSON.stringify(sent),
        syncStatus: 'sent',
      });
      return { kind: 'ok', data: sent };
    }
    if (result.kind === 'offline') {
      await enqueueSend(userId, conversationId, input);
      return { kind: 'queued', data: optimistic };
    }
    const failed: ChatMessage = { ...optimistic, localStatus: 'failed' };
    await sqlite.upsertLocalMessage(userId, {
      id: failed.id,
      conversationId,
      senderId: userId,
      clientMessageId: input.clientMessageId,
      kind: input.kind,
      body: failed.body,
      createdAt,
      payloadJson: JSON.stringify(failed),
      syncStatus: 'failed',
    });
    if (result.kind === 'rejected') return { kind: 'rejected' };
    return {
      kind: 'error',
      message: result.code ?? 'Send failed.',
      data: failed,
    };
  }

  return {
    connectSocket() {
      chatSocket.connect();
    },
    disconnectSocket() {
      chatSocket.disconnect();
    },
    join(conversationId: string) {
      chatSocket.joinConversation(conversationId);
    },
    leave(conversationId: string) {
      chatSocket.leaveConversation(conversationId);
    },
    subscribeSocket: chatSocket.subscribe.bind(chatSocket),

    async loadHistory(
      conversationId: string,
    ): Promise<
      | { kind: 'ok'; data: ChatMessage[] }
      | { kind: 'offline'; data: ChatMessage[] }
      | { kind: 'rejected' }
      | { kind: 'error'; message: string }
    > {
      const userId = getUserId();
      const result = await authorizedFetch((token) =>
        messagesApi.list(token, conversationId, { limit: THREAD_PAGE_SIZE }),
      );
      if (result.kind === 'ok') {
        const items = [...result.data.items].reverse().map((m) => ({
          ...m,
          localStatus: userId ? deriveLocalStatus(m, userId) : undefined,
        }));
        if (userId) {
          for (const m of items) {
            await sqlite.upsertLocalMessage(userId, {
              id: m.id,
              conversationId: m.conversationId,
              senderId: m.senderId,
              clientMessageId: m.clientMessageId,
              kind: m.kind,
              body: m.body,
              createdAt: m.createdAt,
              payloadJson: JSON.stringify(m),
              syncStatus: m.localStatus ?? 'sent',
            });
          }
        }
        return { kind: 'ok', data: items };
      }
      if (result.kind === 'offline' && userId) {
        const rows = await sqlite.listLocalMessages(userId, conversationId);
        return {
          kind: 'offline',
          data: rows.map((r) => {
            const parsed = JSON.parse(r.payloadJson) as ChatMessage;
            return { ...parsed, localStatus: r.syncStatus };
          }),
        };
      }
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'failed') {
        return {
          kind: 'error',
          message: result.code ?? 'Could not load messages.',
        };
      }
      return { kind: 'error', message: 'Could not load messages.' };
    },

    sendText(conversationId: string, body: string): Promise<SendOutcome> {
      return deliver(conversationId, {
        clientMessageId: uuid(),
        kind: 'TEXT',
        body,
      });
    },

    sendMedia(
      conversationId: string,
      input: SendMessageInput,
    ): Promise<SendOutcome> {
      return deliver(conversationId, input);
    },

    /** Sends a failed message again with the same client id and timestamp. */
    async retry(message: ChatMessage): Promise<SendOutcome> {
      const userId = getUserId();
      if (!userId) return { kind: 'rejected' };
      await sqlite.discardFailedQueueItems(userId, message.clientMessageId);
      return deliver(
        message.conversationId,
        {
          clientMessageId: message.clientMessageId,
          kind: message.kind,
          ...(message.body != null ? { body: message.body } : {}),
          ...(message.media.length > 0 ? { media: message.media } : {}),
        },
        message.createdAt,
      );
    },

    async ackDelivered(messageId: string): Promise<void> {
      await authorizedFetch((token) =>
        messagesApi.ackDelivered(token, messageId),
      );
    },

    newClientMessageId: uuid,
  };
}
