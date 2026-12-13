import NetInfo from '@react-native-community/netinfo';
import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { MessagesApi } from '../infrastructure/messagesApi';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import type { SendMessageInput } from '../domain/message';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;

export function createMessengerSync(
  authorizedFetch: AuthFetch,
  messagesApi: MessagesApi,
  sqlite: SqliteMessengerStore,
  getUserId: () => string | null,
) {
  let flushing = false;

  async function flushQueue(): Promise<void> {
    const userId = getUserId();
    if (!userId || flushing) return;
    const net = await NetInfo.fetch();
    if (!net.isConnected || net.isInternetReachable === false) return;

    flushing = true;
    try {
      const pending = (await sqlite.listPending(userId)).filter(
        (i) => i.opType === 'MESSAGE_SEND' || i.opType === 'MESSAGE_RETRY',
      );
      for (const item of pending) {
        await sqlite.updateQueueStatus(item.id, 'in_flight', item.attempts + 1);
        try {
          const payload = JSON.parse(item.payloadJson) as {
            conversationId: string;
            input: SendMessageInput;
          };
          const result = await authorizedFetch((token) =>
            messagesApi.send(token, payload.conversationId, payload.input),
          );
          if (result.kind === 'ok') {
            await sqlite.updateLocalStatus(
              userId,
              payload.input.clientMessageId,
              'sent',
              result.data.id,
              JSON.stringify({ ...result.data, localStatus: 'sent' }),
            );
            await sqlite.removeQueueItem(item.id);
          } else if (result.kind === 'offline') {
            await sqlite.updateQueueStatus(
              item.id,
              'pending',
              item.attempts + 1,
            );
            break;
          } else {
            await sqlite.updateLocalStatus(
              userId,
              payload.input.clientMessageId,
              'failed',
            );
            await sqlite.updateQueueStatus(
              item.id,
              'failed',
              item.attempts + 1,
            );
          }
        } catch {
          await sqlite.updateQueueStatus(item.id, 'failed', item.attempts + 1);
        }
      }
      await authorizedFetch((token) => messagesApi.sync(token));
    } finally {
      flushing = false;
    }
  }

  function start(): () => void {
    const sub = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        void flushQueue();
      }
    });
    void flushQueue();
    return () => sub();
  }

  return { flushQueue, start };
}
