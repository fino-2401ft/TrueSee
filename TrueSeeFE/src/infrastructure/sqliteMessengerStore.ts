import * as SQLite from 'expo-sqlite';
import type { LocalMessageStatus } from '../domain/message';
import type { SyncOpType, SyncQueueStatus } from '../domain/syncQueue';

export interface CachedMessageRow {
  id: string;
  conversationId: string;
  senderId: string;
  clientMessageId: string;
  kind: string;
  body: string | null;
  createdAt: string;
  payloadJson: string;
  syncStatus: LocalMessageStatus;
}

export interface SyncQueueRow {
  id: string;
  userId: string;
  opType: SyncOpType;
  payloadJson: string;
  status: SyncQueueStatus;
  attempts: number;
  nextAttemptAt: string | null;
  createdAt: string;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('truesee_messenger.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS local_message (
          id TEXT NOT NULL,
          userId TEXT NOT NULL,
          conversationId TEXT NOT NULL,
          senderId TEXT NOT NULL,
          clientMessageId TEXT NOT NULL,
          kind TEXT NOT NULL,
          body TEXT,
          createdAt TEXT NOT NULL,
          payloadJson TEXT NOT NULL,
          syncStatus TEXT NOT NULL,
          PRIMARY KEY (userId, clientMessageId)
        );
        CREATE TABLE IF NOT EXISTS sync_queue (
          id TEXT PRIMARY KEY NOT NULL,
          userId TEXT NOT NULL,
          opType TEXT NOT NULL,
          payloadJson TEXT NOT NULL,
          status TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          nextAttemptAt TEXT,
          createdAt TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_message_conv
          ON local_message(userId, conversationId, createdAt);
        CREATE INDEX IF NOT EXISTS idx_sync_queue_user
          ON sync_queue(userId, status, createdAt);
        CREATE TABLE IF NOT EXISTS local_post (
          clientPostId TEXT NOT NULL,
          userId TEXT NOT NULL,
          serverPostId TEXT,
          text TEXT NOT NULL,
          visibility TEXT NOT NULL,
          status TEXT NOT NULL,
          lastError TEXT,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          deletedLocally INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (userId, clientPostId)
        );
        CREATE TABLE IF NOT EXISTS local_post_media (
          id TEXT PRIMARY KEY NOT NULL,
          clientPostId TEXT NOT NULL,
          userId TEXT NOT NULL,
          mediaType TEXT NOT NULL,
          localUri TEXT,
          remoteUrl TEXT,
          durationSeconds REAL
        );
        CREATE INDEX IF NOT EXISTS idx_local_post_user
          ON local_post(userId, createdAt);
        CREATE TABLE IF NOT EXISTS sync_state (
          userId TEXT NOT NULL,
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          PRIMARY KEY (userId, key)
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export interface LocalPostRow {
  clientPostId: string;
  userId: string;
  serverPostId: string | null;
  text: string;
  visibility: string;
  status: string;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  deletedLocally: number;
}

export interface LocalPostMediaRow {
  id: string;
  clientPostId: string;
  userId: string;
  mediaType: string;
  localUri: string | null;
  remoteUrl: string | null;
  durationSeconds: number | null;
}

export interface SqliteMessengerStore {
  upsertLocalMessage(userId: string, row: CachedMessageRow): Promise<void>;
  listLocalMessages(
    userId: string,
    conversationId: string,
  ): Promise<CachedMessageRow[]>;
  updateLocalStatus(
    userId: string,
    clientMessageId: string,
    syncStatus: LocalMessageStatus,
    serverId?: string,
    payloadJson?: string,
  ): Promise<void>;
  enqueue(item: SyncQueueRow): Promise<void>;
  /** pending and in_flight items, oldest first (in_flight = interrupted). */
  listActiveQueue(userId: string): Promise<SyncQueueRow[]>;
  /** Every item of one kind, failed ones included, oldest first. */
  listQueueByType(userId: string, opType: SyncOpType): Promise<SyncQueueRow[]>;
  updateQueuePayload(id: string, payloadJson: string): Promise<void>;
  updateQueueItem(
    id: string,
    patch: {
      status: SyncQueueStatus;
      attempts: number;
      nextAttemptAt: string | null;
    },
  ): Promise<void>;
  removeQueueItem(id: string): Promise<void>;
  /** Drops failed queue items that mention `clientId` (before a manual retry). */
  discardFailedQueueItems(userId: string, clientId: string): Promise<void>;
  getSyncState(userId: string, key: string): Promise<string | null>;
  setSyncState(userId: string, key: string, value: string): Promise<void>;
  upsertLocalPost(row: LocalPostRow): Promise<void>;
  listLocalPosts(userId: string): Promise<LocalPostRow[]>;
  /** Posts written offline that have not reached the server yet. */
  listQueuedLocalPosts(userId: string): Promise<LocalPostRow[]>;
  updateLocalPostStatus(
    userId: string,
    clientPostId: string,
    status: string,
    serverPostId?: string,
    lastError?: string | null,
  ): Promise<void>;
  markLocalPostDeleted(userId: string, clientPostId: string): Promise<void>;
  replaceLocalPostMedia(
    userId: string,
    clientPostId: string,
    media: LocalPostMediaRow[],
  ): Promise<void>;
  listLocalPostMedia(
    userId: string,
    clientPostId: string,
  ): Promise<LocalPostMediaRow[]>;
  setLocalPostMediaRemoteUrl(
    userId: string,
    mediaId: string,
    remoteUrl: string,
  ): Promise<void>;
}

export function createSqliteMessengerStore(): SqliteMessengerStore {
  return {
    async upsertLocalMessage(userId, row) {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO local_message
          (id, userId, conversationId, senderId, clientMessageId, kind, body, createdAt, payloadJson, syncStatus)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(userId, clientMessageId) DO UPDATE SET
           id=excluded.id,
           body=excluded.body,
           payloadJson=excluded.payloadJson,
           syncStatus=excluded.syncStatus`,
        [
          row.id,
          userId,
          row.conversationId,
          row.senderId,
          row.clientMessageId,
          row.kind,
          row.body,
          row.createdAt,
          row.payloadJson,
          row.syncStatus,
        ],
      );
    },
    async listLocalMessages(userId, conversationId) {
      const db = await getDb();
      return db.getAllAsync<CachedMessageRow>(
        `SELECT * FROM local_message
         WHERE userId = ? AND conversationId = ?
         ORDER BY createdAt ASC`,
        [userId, conversationId],
      );
    },
    async updateLocalStatus(
      userId,
      clientMessageId,
      syncStatus,
      serverId,
      payloadJson,
    ) {
      const db = await getDb();
      if (serverId && payloadJson) {
        await db.runAsync(
          `UPDATE local_message SET syncStatus = ?, id = ?, payloadJson = ?
           WHERE userId = ? AND clientMessageId = ?`,
          [syncStatus, serverId, payloadJson, userId, clientMessageId],
        );
      } else {
        await db.runAsync(
          `UPDATE local_message SET syncStatus = ?
           WHERE userId = ? AND clientMessageId = ?`,
          [syncStatus, userId, clientMessageId],
        );
      }
    },
    async enqueue(item) {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO sync_queue
          (id, userId, opType, payloadJson, status, attempts, nextAttemptAt, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.userId,
          item.opType,
          item.payloadJson,
          item.status,
          item.attempts,
          item.nextAttemptAt,
          item.createdAt,
        ],
      );
    },
    async listActiveQueue(userId) {
      const db = await getDb();
      return db.getAllAsync<SyncQueueRow>(
        `SELECT * FROM sync_queue
         WHERE userId = ? AND status IN ('pending', 'in_flight')
         ORDER BY createdAt ASC, rowid ASC`,
        [userId],
      );
    },
    async listQueueByType(userId, opType) {
      const db = await getDb();
      return db.getAllAsync<SyncQueueRow>(
        `SELECT * FROM sync_queue WHERE userId = ? AND opType = ?
         ORDER BY createdAt ASC, rowid ASC`,
        [userId, opType],
      );
    },
    async updateQueuePayload(id, payloadJson) {
      const db = await getDb();
      await db.runAsync(`UPDATE sync_queue SET payloadJson = ? WHERE id = ?`, [
        payloadJson,
        id,
      ]);
    },
    async updateQueueItem(id, patch) {
      const db = await getDb();
      await db.runAsync(
        `UPDATE sync_queue SET status = ?, attempts = ?, nextAttemptAt = ?
         WHERE id = ?`,
        [patch.status, patch.attempts, patch.nextAttemptAt, id],
      );
    },
    async getSyncState(userId, key) {
      const db = await getDb();
      const row = await db.getFirstAsync<{ value: string }>(
        `SELECT value FROM sync_state WHERE userId = ? AND key = ?`,
        [userId, key],
      );
      return row?.value ?? null;
    },
    async setSyncState(userId, key, value) {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO sync_state (userId, key, value) VALUES (?, ?, ?)
         ON CONFLICT(userId, key) DO UPDATE SET value = excluded.value`,
        [userId, key, value],
      );
    },
    async removeQueueItem(id) {
      const db = await getDb();
      await db.runAsync(`DELETE FROM sync_queue WHERE id = ?`, [id]);
    },
    async discardFailedQueueItems(userId, clientId) {
      const db = await getDb();
      await db.runAsync(
        `DELETE FROM sync_queue
         WHERE userId = ? AND status = 'failed' AND instr(payloadJson, ?) > 0`,
        [userId, `"${clientId}"`],
      );
    },
    async upsertLocalPost(row) {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO local_post
          (clientPostId, userId, serverPostId, text, visibility, status, lastError, createdAt, updatedAt, deletedLocally)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(userId, clientPostId) DO UPDATE SET
           serverPostId=excluded.serverPostId,
           text=excluded.text,
           visibility=excluded.visibility,
           status=excluded.status,
           lastError=excluded.lastError,
           updatedAt=excluded.updatedAt,
           deletedLocally=excluded.deletedLocally`,
        [
          row.clientPostId,
          row.userId,
          row.serverPostId,
          row.text,
          row.visibility,
          row.status,
          row.lastError,
          row.createdAt,
          row.updatedAt,
          row.deletedLocally,
        ],
      );
    },
    async listLocalPosts(userId) {
      const db = await getDb();
      return db.getAllAsync<LocalPostRow>(
        `SELECT * FROM local_post WHERE userId = ? AND deletedLocally = 0 ORDER BY createdAt DESC`,
        [userId],
      );
    },
    async listQueuedLocalPosts(userId) {
      const db = await getDb();
      return db.getAllAsync<LocalPostRow>(
        `SELECT * FROM local_post
         WHERE userId = ? AND deletedLocally = 0 AND status IN ('queued', 'sending')
         ORDER BY createdAt DESC`,
        [userId],
      );
    },
    async updateLocalPostStatus(
      userId,
      clientPostId,
      status,
      serverPostId,
      lastError,
    ) {
      const db = await getDb();
      await db.runAsync(
        `UPDATE local_post SET status = ?, serverPostId = COALESCE(?, serverPostId), lastError = ?, updatedAt = ?
         WHERE userId = ? AND clientPostId = ?`,
        [
          status,
          serverPostId ?? null,
          lastError ?? null,
          new Date().toISOString(),
          userId,
          clientPostId,
        ],
      );
    },
    async markLocalPostDeleted(userId, clientPostId) {
      const db = await getDb();
      await db.runAsync(
        `UPDATE local_post SET deletedLocally = 1, updatedAt = ?
         WHERE userId = ? AND clientPostId = ?`,
        [new Date().toISOString(), userId, clientPostId],
      );
    },
    async replaceLocalPostMedia(userId, clientPostId, media) {
      const db = await getDb();
      await db.runAsync(
        `DELETE FROM local_post_media WHERE userId = ? AND clientPostId = ?`,
        [userId, clientPostId],
      );
      for (const m of media) {
        await db.runAsync(
          `INSERT INTO local_post_media
            (id, clientPostId, userId, mediaType, localUri, remoteUrl, durationSeconds)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            m.id,
            m.clientPostId,
            m.userId,
            m.mediaType,
            m.localUri,
            m.remoteUrl,
            m.durationSeconds,
          ],
        );
      }
    },
    async listLocalPostMedia(userId, clientPostId) {
      const db = await getDb();
      return db.getAllAsync<LocalPostMediaRow>(
        `SELECT * FROM local_post_media WHERE userId = ? AND clientPostId = ?
         ORDER BY rowid ASC`,
        [userId, clientPostId],
      );
    },
    async setLocalPostMediaRemoteUrl(userId, mediaId, remoteUrl) {
      const db = await getDb();
      await db.runAsync(
        `UPDATE local_post_media SET remoteUrl = ? WHERE userId = ? AND id = ?`,
        [remoteUrl, userId, mediaId],
      );
    },
  };
}
