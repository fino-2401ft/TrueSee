import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { MessagesApi } from '../infrastructure/messagesApi';
import type { ChatSocketClient } from '../infrastructure/chatSocket';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import type {
  ChatMessage,
  LocalMessageStatus,
  SendMessageInput,
} from '../domain/message';
import NetInfo from '@react-native-community/netinfo';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;

function deriveLocalStatus(
  message: ChatMessage,
  myUserId: string,
): LocalMessageStatus {
  if (message.senderId !== myUserId) return 'sent';
  if (message.localStatus) return message.localStatus;
  const readCount = message.read?.readCount ?? 0;
  if (readCount > 0) return 'read';
  if ((message.delivery?.deliveredCount ?? 0) > 0) return 'delivered';
  return 'sent';
}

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
) {
  return {
    connectSocket(accessToken: string) {
      chatSocket.connect(accessToken);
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
    setSocketHandlers: chatSocket.setHandlers.bind(chatSocket),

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
        messagesApi.list(token, conversationId, { limit: 40 }),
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

    async sendText(
      conversationId: string,
      body: string,
    ): Promise<
      | { kind: 'ok'; data: ChatMessage }
      | { kind: 'queued'; data: ChatMessage }
      | { kind: 'rejected' }
      | { kind: 'error'; message: string }
    > {
      const userId = getUserId();
      if (!userId) return { kind: 'rejected' };
      const clientMessageId = uuid();
      const optimistic: ChatMessage = {
        id: clientMessageId,
        conversationId,
        senderId: userId,
        clientMessageId,
        kind: 'TEXT',
        body,
        media: [],
        createdAt: new Date().toISOString(),
        localStatus: 'sending',
      };
      await sqlite.upsertLocalMessage(userId, {
        id: optimistic.id,
        conversationId,
        senderId: userId,
        clientMessageId,
        kind: 'TEXT',
        body,
        createdAt: optimistic.createdAt,
        payloadJson: JSON.stringify(optimistic),
        syncStatus: 'sending',
      });

      const net = await NetInfo.fetch();
      const online = Boolean(
        net.isConnected && net.isInternetReachable !== false,
      );
      const input: SendMessageInput = {
        clientMessageId,
        kind: 'TEXT',
        body,
      };

      if (!online) {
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
          clientMessageId,
          kind: sent.kind,
          body: sent.body,
          createdAt: sent.createdAt,
          payloadJson: JSON.stringify(sent),
          syncStatus: 'sent',
        });
        return { kind: 'ok', data: sent };
      }
      if (result.kind === 'offline') {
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
        return { kind: 'queued', data: optimistic };
      }
      await sqlite.updateLocalStatus(userId, clientMessageId, 'failed');
      if (result.kind === 'rejected') return { kind: 'rejected' };
      return { kind: 'error', message: result.code ?? 'Send failed.' };
    },

    async sendMedia(
      conversationId: string,
      input: SendMessageInput,
    ): Promise<
      | { kind: 'ok'; data: ChatMessage }
      | { kind: 'queued'; data: ChatMessage }
      | { kind: 'rejected' }
      | { kind: 'error'; message: string }
    > {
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
        createdAt: new Date().toISOString(),
        localStatus: 'sending',
      };
      await sqlite.upsertLocalMessage(userId, {
        id: optimistic.id,
        conversationId,
        senderId: userId,
        clientMessageId: input.clientMessageId,
        kind: input.kind,
        body: optimistic.body,
        createdAt: optimistic.createdAt,
        payloadJson: JSON.stringify(optimistic),
        syncStatus: 'sending',
      });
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
      await sqlite.updateLocalStatus(userId, input.clientMessageId, 'failed');
      if (result.kind === 'rejected') return { kind: 'rejected' };
      if (result.kind === 'offline') {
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
        return { kind: 'queued', data: optimistic };
      }
      return { kind: 'error', message: result.code ?? 'Send failed.' };
    },

    async ackDelivered(messageId: string): Promise<void> {
      await authorizedFetch((token) =>
        messagesApi.ackDelivered(token, messageId),
      );
    },

    newClientMessageId: uuid,
  };
}
