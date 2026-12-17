import type { Connectivity } from '../../src/application/connectivity';
import type { SyncQueueItem, SyncOpType } from '../../src/domain/syncQueue';
import type {
  CachedMessageRow,
  LocalPostMediaRow,
  LocalPostRow,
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
  const localPosts = new Map<string, LocalPostRow>();
  const postMedia = new Map<string, LocalPostMediaRow[]>();

  const store: Pick<
    SqliteMessengerStore,
    | 'listActiveQueue'
    | 'listQueueByType'
    | 'updateQueueItem'
    | 'updateQueuePayload'
    | 'removeQueueItem'
    | 'updateLocalStatus'
    | 'upsertLocalMessage'
    | 'getSyncState'
    | 'setSyncState'
    | 'updateLocalPostStatus'
    | 'markLocalPostDeleted'
    | 'listLocalPostMedia'
    | 'setLocalPostMediaRemoteUrl'
    | 'replaceLocalPostMedia'
    | 'upsertLocalPost'
    | 'listQueuedLocalPosts'
    | 'enqueue'
    | 'discardFailedQueueItems'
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
    listQueueByType: (userId, opType) =>
      Promise.resolve(
        queue
          .filter((i) => i.userId === userId && i.opType === opType)
          .map((i) => ({ ...i })),
      ),
    updateQueuePayload: (id, payloadJson) => {
      const item = queue.find((i) => i.id === id);
      if (item) item.payloadJson = payloadJson;
      return Promise.resolve();
    },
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
    listLocalPostMedia: (_userId, clientPostId) =>
      Promise.resolve(
        (postMedia.get(clientPostId) ?? []).map((m) => ({ ...m })),
      ),
    setLocalPostMediaRemoteUrl: (_userId, mediaId, remoteUrl) => {
      for (const rows of postMedia.values()) {
        const row = rows.find((m) => m.id === mediaId);
        if (row) row.remoteUrl = remoteUrl;
      }
      return Promise.resolve();
    },
    replaceLocalPostMedia: (_userId, clientPostId, media) => {
      postMedia.set(
        clientPostId,
        media.map((m) => ({ ...m })),
      );
      return Promise.resolve();
    },
    upsertLocalPost: (row) => {
      localPosts.set(row.clientPostId, { ...row });
      return Promise.resolve();
    },
    listQueuedLocalPosts: (userId) =>
      Promise.resolve(
        [...localPosts.values()].filter(
          (p) =>
            p.userId === userId &&
            p.deletedLocally === 0 &&
            (p.status === 'queued' || p.status === 'sending'),
        ),
      ),
    enqueue: (item) => {
      queue.push({ ...item });
      return Promise.resolve();
    },
    discardFailedQueueItems: (userId, clientId) => {
      for (let i = queue.length - 1; i >= 0; i -= 1) {
        const item = queue[i];
        if (
          item &&
          item.userId === userId &&
          item.status === 'failed' &&
          item.payloadJson.includes(`"${clientId}"`)
        ) {
          queue.splice(i, 1);
        }
      }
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
    localPosts,
    postMedia,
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
