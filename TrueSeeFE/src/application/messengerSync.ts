import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { MessagesApi } from '../infrastructure/messagesApi';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import {
  deriveLocalStatus,
  type ChatMessage,
  type SendMessageInput,
} from '../domain/message';
import type { Connectivity } from './connectivity';
import { createSyncRunner } from './syncRunner';
import { singleTab, type Tabs } from './tabs';

/** What background sync did to a message written offline. */
export type QueuedMessageEvent =
  | { kind: 'sent'; message: ChatMessage }
  | { kind: 'failed'; conversationId: string; clientMessageId: string };

export const MESSAGES_WATERMARK_KEY = 'messages.lastSyncedAt';
/** Re-read a little before the watermark so equal timestamps are not missed. */
export const CATCH_UP_OVERLAP_MS = 1_000;
/** Upper bound on pages pulled per reconnect; older gaps load with history. */
export const CATCH_UP_MAX_PAGES = 10;

export type MessengerSyncStore = Pick<
  SqliteMessengerStore,
  | 'listActiveQueue'
  | 'updateQueueItem'
  | 'removeQueueItem'
  | 'updateLocalStatus'
  | 'upsertLocalMessage'
  | 'getSyncState'
  | 'setSyncState'
>;

interface QueuedMessage {
  conversationId: string;
  input: SendMessageInput;
}

export function createMessengerSync(
  authorizedFetch: AuthorizedFetch,
  messagesApi: MessagesApi,
  store: MessengerSyncStore,
  getUserId: () => string | null,
  connectivity: Connectivity,
  now?: () => number,
  tabs: Tabs = singleTab,
) {
  const events = tabs.emitter<QueuedMessageEvent>('messages');

  async function saveMessage(userId: string, message: ChatMessage) {
    const localStatus = deriveLocalStatus(message, userId);
    await store.upsertLocalMessage(userId, {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      clientMessageId: message.clientMessageId,
      kind: message.kind,
      body: message.body,
      createdAt: message.createdAt,
      payloadJson: JSON.stringify({ ...message, localStatus }),
      syncStatus: localStatus,
    });
  }

  /**
   * Pulls messages created while the app was away and stores them in SQLite.
   * The first run takes only the newest page. The watermark moves only after
   * every page is stored, so a failure part-way is retried next time.
   */
  async function catchUp(userId: string): Promise<void> {
    const watermark = await store.getSyncState(userId, MESSAGES_WATERMARK_KEY);
    const since = watermark
      ? new Date(Date.parse(watermark) - CATCH_UP_OVERLAP_MS).toISOString()
      : undefined;

    let newest = watermark ? Date.parse(watermark) : 0;
    let cursor: string | undefined;
    for (let page = 0; page < CATCH_UP_MAX_PAGES; page += 1) {
      const result = await authorizedFetch((token) =>
        messagesApi.sync(token, { since, cursor }),
      );
      if (result.kind !== 'ok') return;
      for (const message of result.data.items) {
        await saveMessage(userId, message);
        newest = Math.max(newest, Date.parse(message.createdAt));
      }
      cursor = result.data.nextCursor ?? undefined;
      if (!cursor || !since) break;
    }
    if (newest > 0) {
      await store.setSyncState(
        userId,
        MESSAGES_WATERMARK_KEY,
        new Date(newest).toISOString(),
      );
    }
  }

  const runner = createSyncRunner({
    store,
    connectivity,
    getUserId,
    now,
    tabs,
    catchUp,
    handler: {
      opTypes: ['MESSAGE_SEND', 'MESSAGE_RETRY'],
      send(_userId, item) {
        const payload = JSON.parse(item.payloadJson) as QueuedMessage;
        return authorizedFetch((token) =>
          messagesApi.send(token, payload.conversationId, payload.input),
        );
      },
      async onSent(userId, item, data) {
        const payload = JSON.parse(item.payloadJson) as QueuedMessage;
        const sent: ChatMessage = {
          ...(data as ChatMessage),
          localStatus: 'sent',
        };
        await store.updateLocalStatus(
          userId,
          payload.input.clientMessageId,
          'sent',
          sent.id,
          JSON.stringify(sent),
        );
        events.emit({ kind: 'sent', message: sent });
      },
      async onGaveUp(userId, item) {
        const payload = JSON.parse(item.payloadJson) as QueuedMessage;
        await store.updateLocalStatus(
          userId,
          payload.input.clientMessageId,
          'failed',
        );
        events.emit({
          kind: 'failed',
          conversationId: payload.conversationId,
          clientMessageId: payload.input.clientMessageId,
        });
      },
    },
  });

  return { ...runner, subscribe: events.subscribe };
}
