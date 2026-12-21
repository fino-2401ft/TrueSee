import type {
  CachedMessageRow,
  LocalPostMediaRow,
  LocalPostRow,
  SqliteMessengerStore,
  SyncQueueRow,
} from './sqliteMessengerStore';
import type { BrowserFiles } from './webFiles';
import type { WebDatabase, WebStoreName } from './webDatabase';

type Stored<T> = T & { seq: number };
/** A `blob:` address dies with the page, so the file itself is stored. */
type StoredMedia = LocalPostMediaRow & { file?: Blob };

/** Every row whose index key starts with `prefix`. */
function startingWith(...prefix: string[]): IDBKeyRange {
  return IDBKeyRange.bound(prefix, [...prefix, []]);
}

function withoutSeq<T>({ seq: _seq, ...row }: Stored<T>): T {
  return row as unknown as T;
}

/** The SQLite store's behaviour on IndexedDB; both pass the same tests. */
export function createIndexedDbStore(
  db: WebDatabase,
  files: BrowserFiles,
): SqliteMessengerStore {
  /** Addresses given out for stored files, one per media row. */
  const urls = new Map<string, string>();

  /** Changes the row that `find` returns; does nothing when there is none. */
  function change<T>(
    store: WebStoreName,
    find: (store: IDBObjectStore) => IDBRequest,
    patch: (row: T) => T,
  ): Promise<void> {
    return db.run(store, 'readwrite', (tx) => {
      const rows = tx.objectStore(store);
      const found = find(rows);
      found.onsuccess = () => {
        const row = found.result as T | undefined;
        if (row !== undefined) rows.put(patch(row));
      };
    });
  }

  /** Deletes the rows of an index range that match, then calls `done`. */
  function removeWhere<T>(
    tx: IDBTransaction,
    store: WebStoreName,
    index: string,
    range: IDBKeyRange | IDBValidKey,
    matches: (row: T) => boolean = () => true,
    done?: () => void,
  ): void {
    const request = tx.objectStore(store).index(index).openCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return done?.();
      if (matches(cursor.value as T)) cursor.delete();
      cursor.continue();
    };
  }

  async function listQueue(
    userId: string,
    matches: (row: SyncQueueRow) => boolean,
  ): Promise<SyncQueueRow[]> {
    const rows = await db.run<Stored<SyncQueueRow>[]>(
      'queue',
      'readonly',
      (tx) =>
        tx.objectStore('queue').index('byUser').getAll(startingWith(userId)),
    );
    return rows.filter(matches).map((row) => withoutSeq<SyncQueueRow>(row));
  }

  async function listPosts(userId: string): Promise<LocalPostRow[]> {
    const rows = await db.run<LocalPostRow[]>('posts', 'readonly', (tx) =>
      tx.objectStore('posts').index('byUser').getAll(startingWith(userId)),
    );
    return rows.filter((row) => row.deletedLocally === 0).reverse();
  }

  function forgetUrl(mediaId: string): void {
    const url = urls.get(mediaId);
    if (url) files.release(url);
    urls.delete(mediaId);
  }

  return {
    upsertLocalMessage(userId, row) {
      return db.run('messages', 'readwrite', (tx) => {
        const messages = tx.objectStore('messages');
        const found = messages.get([userId, row.clientMessageId]);
        found.onsuccess = () => {
          const old = found.result as CachedMessageRow | undefined;
          messages.put(
            old
              ? {
                  ...old,
                  id: row.id,
                  body: row.body,
                  payloadJson: row.payloadJson,
                  syncStatus: row.syncStatus,
                }
              : { ...row, userId },
          );
        };
      });
    },
    listLocalMessages(userId, conversationId) {
      return db.run<CachedMessageRow[]>('messages', 'readonly', (tx) =>
        tx
          .objectStore('messages')
          .index('byConversation')
          .getAll(startingWith(userId, conversationId)),
      );
    },
    updateLocalStatus(
      userId,
      clientMessageId,
      syncStatus,
      serverId,
      payloadJson,
    ) {
      return change<CachedMessageRow>(
        'messages',
        (store) => store.get([userId, clientMessageId]),
        (row) => ({
          ...row,
          syncStatus,
          ...(serverId && payloadJson ? { id: serverId, payloadJson } : {}),
        }),
      );
    },
    enqueue(item) {
      return db.run('queue', 'readwrite', (tx) => {
        tx.objectStore('queue').add({ ...item });
      });
    },
    listActiveQueue: (userId) =>
      listQueue(
        userId,
        (row) => row.status === 'pending' || row.status === 'in_flight',
      ),
    listQueueByType: (userId, opType) =>
      listQueue(userId, (row) => row.opType === opType),
    updateQueuePayload(id, payloadJson) {
      return change<SyncQueueRow>(
        'queue',
        (store) => store.index('byId').get(id),
        (row) => ({ ...row, payloadJson }),
      );
    },
    updateQueueItem(id, { status, attempts, nextAttemptAt }) {
      return change<SyncQueueRow>(
        'queue',
        (store) => store.index('byId').get(id),
        (row) => ({ ...row, status, attempts, nextAttemptAt }),
      );
    },
    async removeQueueItem(id) {
      await db.run('queue', 'readwrite', (tx) =>
        removeWhere(tx, 'queue', 'byId', id),
      );
    },
    async discardFailedQueueItems(userId, clientId) {
      await db.run('queue', 'readwrite', (tx) =>
        removeWhere<SyncQueueRow>(
          tx,
          'queue',
          'byUser',
          startingWith(userId),
          (row) =>
            row.status === 'failed' &&
            row.payloadJson.includes(`"${clientId}"`),
        ),
      );
    },
    async getSyncState(userId, key) {
      const row = await db.run<{ value: string } | undefined>(
        'state',
        'readonly',
        (tx) => tx.objectStore('state').get([userId, key]),
      );
      return row?.value ?? null;
    },
    setSyncState(userId, key, value) {
      return db.run('state', 'readwrite', (tx) => {
        tx.objectStore('state').put({ userId, key, value });
      });
    },
    upsertLocalPost(row) {
      return db.run('posts', 'readwrite', (tx) => {
        const posts = tx.objectStore('posts');
        const found = posts.get([row.userId, row.clientPostId]);
        found.onsuccess = () => {
          const old = found.result as LocalPostRow | undefined;
          posts.put({ ...row, createdAt: old?.createdAt ?? row.createdAt });
        };
      });
    },
    listLocalPosts: listPosts,
    async listQueuedLocalPosts(userId) {
      const rows = await listPosts(userId);
      return rows.filter(
        (row) => row.status === 'queued' || row.status === 'sending',
      );
    },
    updateLocalPostStatus(
      userId,
      clientPostId,
      status,
      serverPostId,
      lastError,
    ) {
      return change<LocalPostRow>(
        'posts',
        (store) => store.get([userId, clientPostId]),
        (row) => ({
          ...row,
          status,
          serverPostId: serverPostId ?? row.serverPostId,
          lastError: lastError ?? null,
          updatedAt: new Date().toISOString(),
        }),
      );
    },
    markLocalPostDeleted(userId, clientPostId) {
      return change<LocalPostRow>(
        'posts',
        (store) => store.get([userId, clientPostId]),
        (row) => ({
          ...row,
          deletedLocally: 1,
          updatedAt: new Date().toISOString(),
        }),
      );
    },
    async replaceLocalPostMedia(userId, clientPostId, media) {
      // Read first: a transaction ends while it waits for anything else.
      const rows = await Promise.all(
        media.map(async (row): Promise<StoredMedia> =>
          row.localUri?.startsWith('blob:')
            ? { ...row, file: await files.read(row.localUri) }
            : { ...row },
        ),
      );
      await db.run('postMedia', 'readwrite', (tx) => {
        const range = IDBKeyRange.only([userId, clientPostId]);
        removeWhere(
          tx,
          'postMedia',
          'byPost',
          range,
          () => true,
          () => {
            for (const row of rows) tx.objectStore('postMedia').add(row);
          },
        );
      });
      for (const row of media) if (!row.localUri) forgetUrl(row.id);
    },
    async listLocalPostMedia(userId, clientPostId) {
      const rows = await db.run<Stored<StoredMedia>[]>(
        'postMedia',
        'readonly',
        (tx) =>
          tx
            .objectStore('postMedia')
            .index('byPost')
            .getAll([userId, clientPostId]),
      );
      return rows.map((stored) => {
        const { file, ...row } = withoutSeq<StoredMedia>(stored);
        if (!file) return row;
        const url = urls.get(row.id) ?? files.url(file);
        urls.set(row.id, url);
        return { ...row, localUri: url };
      });
    },
    setLocalPostMediaRemoteUrl(userId, mediaId, remoteUrl) {
      return change<LocalPostMediaRow>(
        'postMedia',
        (store) => store.index('byId').get(mediaId),
        (row) => (row.userId === userId ? { ...row, remoteUrl } : row),
      );
    },
  };
}
