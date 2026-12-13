import type { Connectivity } from '../../src/application/connectivity';
import type { SyncQueueItem, SyncOpType } from '../../src/domain/syncQueue';
import type {
  CachedMessageRow,
  SqliteMessengerStore,
} from '../../src/infrastructure/sqliteMessengerStore';

export const USER_ID = 'user-1';

/** In-memory stand-in for the parts of the SQLite store that sync uses. */
export function createFakeStore() {
  const queue: SyncQueueItem[] = [];
  const messages = new Map<string, CachedMessageRow>();
  const syncState = new Map<string, string>();
  const postStatus = new Map<
    string,
    { status: string; serverPostId?: string; lastError?: string | null }
  >();
  const deletedPosts = new Set<string>();

  const store: Pick<
    SqliteMessengerStore,
    | 'listActiveQueue'
    | 'updateQueueItem'
    | 'removeQueueItem'
    | 'updateLocalStatus'
    | 'upsertLocalMessage'
    | 'getSyncState'
    | 'setSyncState'
    | 'updateLocalPostStatus'
    | 'markLocalPostDeleted'
  > = {
    listActiveQueue: (userId) =>
      Promise.resolve(
        queue
          .filter(
            (i) =>
              i.userId === userId &&
              (i.status === 'pending' || i.status === 'in_flight'),
          )
          .map((i) => ({ ...i })),
      ),
    updateQueueItem: (id, patch) => {
      const item = queue.find((i) => i.id === id);
      if (item) Object.assign(item, patch);
      return Promise.resolve();
    },
    removeQueueItem: (id) => {
      const index = queue.findIndex((i) => i.id === id);
      if (index >= 0) queue.splice(index, 1);
      return Promise.resolve();
    },
    updateLocalStatus: (userId, clientMessageId, syncStatus, serverId) => {
      const row = messages.get(clientMessageId);
      if (row) {
        row.syncStatus = syncStatus;
        if (serverId) row.id = serverId;
      }
      return Promise.resolve();
    },
    upsertLocalMessage: (_userId, row) => {
      messages.set(row.clientMessageId, { ...row });
      return Promise.resolve();
    },
    getSyncState: (userId, key) =>
      Promise.resolve(syncState.get(`${userId}:${key}`) ?? null),
    setSyncState: (userId, key, value) => {
      syncState.set(`${userId}:${key}`, value);
      return Promise.resolve();
    },
    updateLocalPostStatus: (
      _userId,
      clientPostId,
      status,
      serverPostId,
      lastError,
    ) => {
      postStatus.set(clientPostId, { status, serverPostId, lastError });
      return Promise.resolve();
    },
    markLocalPostDeleted: (_userId, clientPostId) => {
      deletedPosts.add(clientPostId);
      return Promise.resolve();
    },
  };

  let seq = 0;
  function enqueue(
    opType: SyncOpType,
    payload: unknown,
    overrides: Partial<SyncQueueItem> = {},
  ): SyncQueueItem {
    seq += 1;
    const item: SyncQueueItem = {
      id: `q${seq}`,
      userId: USER_ID,
      opType,
      payloadJson: JSON.stringify(payload),
      status: 'pending',
      attempts: 0,
      nextAttemptAt: null,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString(),
      ...overrides,
    };
    queue.push(item);
    return item;
  }

  return {
    store,
    queue,
    messages,
    syncState,
    postStatus,
    deletedPosts,
    enqueue,
  };
}

export function createFakeConnectivity(initiallyOnline = true) {
  let online = initiallyOnline;
  const listeners = new Set<() => void>();
  const connectivity: Connectivity = {
    isOnline: () => Promise.resolve(online),
    onOnline: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    connectivity,
    listenerCount: () => listeners.size,
    goOnline() {
      online = true;
      listeners.forEach((l) => l());
    },
    goOffline() {
      online = false;
    },
  };
}
