import 'fake-indexeddb/auto';
import type { SyncQueueItem } from '../../src/domain/syncQueue';
import { createIndexedDbStore } from '../../src/infrastructure/indexedDbStore';
import {
  createSqliteMessengerStore,
  type CachedMessageRow,
  type LocalPostMediaRow,
  type LocalPostRow,
} from '../../src/infrastructure/sqliteMessengerStore';
import { createWebDatabase } from '../../src/infrastructure/webDatabase';
import {
  createWebStoryFiles,
  type BrowserFiles,
} from '../../src/infrastructure/webFiles';

// The phone's database, on the SQLite that comes with Node.
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: () => {
    const { DatabaseSync } =
      jest.requireActual<typeof import('node:sqlite')>('node:sqlite');
    const db = new DatabaseSync(':memory:');
    return Promise.resolve({
      execAsync: (sql: string) => Promise.resolve(db.exec(sql)),
      runAsync: async (sql: string, values: (string | number | null)[]) =>
        Promise.resolve(db.prepare(sql).run(...values)),
      getAllAsync: async (sql: string, values: (string | number | null)[]) =>
        Promise.resolve(db.prepare(sql).all(...values)),
      getFirstAsync: async (sql: string, values: (string | number | null)[]) =>
        Promise.resolve(db.prepare(sql).get(...values) ?? null),
    });
  },
}));

/** One page of the browser: its `blob:` addresses end with it. */
function createPage() {
  const open = new Map<string, Blob>();
  let next = 0;
  const files: BrowserFiles = {
    read: (url) => {
      const file = open.get(url);
      return file ? Promise.resolve(file) : Promise.reject(new Error('gone'));
    },
    url: (file) => {
      const url = `blob:${(next += 1)}`;
      open.set(url, file);
      return url;
    },
    release: (url) => void open.delete(url),
  };
  return { files, open };
}

let users = 0;
const newUser = () => `user-${(users += 1)}`;

describe.each([
  ['SQLite', () => createSqliteMessengerStore()],
  [
    'IndexedDB',
    () => createIndexedDbStore(createWebDatabase(), createPage().files),
  ],
])('local store on %s', (_name, create) => {
  const store = create();

  const message = (
    id: string,
    more: Partial<CachedMessageRow> = {},
  ): CachedMessageRow => ({
    id,
    conversationId: 'c1',
    senderId: 's',
    clientMessageId: id,
    kind: 'TEXT',
    body: 'hi',
    createdAt: '2026-01-01T00:00:01.000Z',
    payloadJson: '{}',
    syncStatus: 'sending' as const,
    ...more,
  });
  const queued = (
    userId: string,
    id: string,
    more: Partial<SyncQueueItem> = {},
  ): SyncQueueItem => ({
    id: `${userId}-${id}`,
    userId,
    opType: 'POST_CREATE',
    payloadJson: '{}',
    status: 'pending',
    attempts: 0,
    nextAttemptAt: null,
    createdAt: '2026-01-01T00:00:01.000Z',
    ...more,
  });
  const post = (
    userId: string,
    id: string,
    more: Partial<LocalPostRow> = {},
  ): LocalPostRow => ({
    clientPostId: id,
    userId,
    serverPostId: null,
    text: id,
    visibility: 'PUBLIC',
    status: 'queued',
    lastError: null,
    createdAt: '2026-01-01T00:00:01.000Z',
    updatedAt: '2026-01-01T00:00:01.000Z',
    deletedLocally: 0,
    ...more,
  });
  const media = (
    userId: string,
    id: string,
    more: Partial<LocalPostMediaRow> = {},
  ): LocalPostMediaRow => ({
    id: `${userId}-${id}`,
    clientPostId: 'p1',
    userId,
    mediaType: 'IMAGE',
    localUri: `data:${id}`,
    remoteUrl: null,
    durationSeconds: null,
    ...more,
  });

  it('lists the messages of one conversation and account in order', async () => {
    const [me, other] = [newUser(), newUser()];
    const later = '2026-01-01T00:00:02.000Z';
    await store.upsertLocalMessage(me, message('b', { createdAt: later }));
    await store.upsertLocalMessage(me, message('a'));
    await store.upsertLocalMessage(me, message('x', { conversationId: 'c10' }));
    await store.upsertLocalMessage(other, message('a'));
    const rows = await store.listLocalMessages(me, 'c1');
    expect(rows.map((r) => r.id)).toEqual(['a', 'b']);
    expect(rows[0]).toMatchObject(message('a'));
  });

  it('updates a message it already has, keeping its time', async () => {
    const me = newUser();
    await store.upsertLocalMessage(me, message('a'));
    await store.upsertLocalMessage(
      me,
      message('server', {
        clientMessageId: 'a',
        body: 'new',
        createdAt: '2027-01-01T00:00:00.000Z',
        syncStatus: 'sent',
      }),
    );
    expect(await store.listLocalMessages(me, 'c1')).toEqual([
      expect.objectContaining({
        id: 'server',
        body: 'new',
        createdAt: message('a').createdAt,
        syncStatus: 'sent',
      }),
    ]);
    await store.updateLocalStatus(me, 'a', 'failed');
    await store.updateLocalStatus(me, 'missing', 'failed');
    const [row] = await store.listLocalMessages(me, 'c1');
    expect(row).toMatchObject({ id: 'server', syncStatus: 'failed' });
    await store.updateLocalStatus(me, 'a', 'sent', 's2', '{"n":1}');
    expect((await store.listLocalMessages(me, 'c1'))[0]).toMatchObject({
      id: 's2',
      payloadJson: '{"n":1}',
    });
  });

  it('keeps the order of the queue, also within one millisecond', async () => {
    const [me, other] = [newUser(), newUser()];
    const early = '2026-01-01T00:00:00.000Z';
    for (const id of ['z', 'm', 'a']) await store.enqueue(queued(me, id));
    await store.enqueue(queued(me, 'first', { createdAt: early }));
    await store.enqueue(queued(other, 'z'));
    const rows = await store.listActiveQueue(me);
    expect(rows).toEqual([
      queued(me, 'first', { createdAt: early }),
      queued(me, 'z'),
      queued(me, 'm'),
      queued(me, 'a'),
    ]);
  });

  it('refuses the same queue item twice', async () => {
    const me = newUser();
    await store.enqueue(queued(me, 'a'));
    await expect(store.enqueue(queued(me, 'a'))).rejects.toThrow();
    expect(await store.listActiveQueue(me)).toHaveLength(1);
  });

  it('changes, filters and removes queue items', async () => {
    const me = newUser();
    await store.enqueue(queued(me, 'a', { payloadJson: '{"id":"p1"}' }));
    await store.enqueue(queued(me, 'b', { payloadJson: '{"id":"p10"}' }));
    await store.enqueue(queued(me, 's', { opType: 'STORY_CREATE' }));
    const failed = {
      status: 'failed' as const,
      attempts: 3,
      nextAttemptAt: null,
    };
    await store.updateQueueItem(`${me}-a`, failed);
    await store.updateQueueItem(`${me}-b`, failed);
    await store.updateQueuePayload(`${me}-s`, '{"x":1}');

    const active = await store.listActiveQueue(me);
    expect(active.map((i) => i.payloadJson)).toEqual(['{"x":1}']);
    const posts = () => store.listQueueByType(me, 'POST_CREATE');
    expect((await posts())[0]).toMatchObject(failed);

    // "p1" must not match "p10".
    await store.discardFailedQueueItems(me, 'p1');
    expect((await posts()).map((i) => i.id)).toEqual([`${me}-b`]);
    await store.removeQueueItem(`${me}-b`);
    await store.removeQueueItem('missing');
    expect(await posts()).toEqual([]);
    expect(await store.listQueueByType(me, 'STORY_CREATE')).toHaveLength(1);
  });

  it('keeps sync state per account', async () => {
    const [me, other] = [newUser(), newUser()];
    expect(await store.getSyncState(me, 'cursor')).toBeNull();
    await store.setSyncState(me, 'cursor', '1');
    await store.setSyncState(me, 'cursor', '2');
    expect(await store.getSyncState(me, 'cursor')).toBe('2');
    expect(await store.getSyncState(other, 'cursor')).toBeNull();
  });

  it('keeps posts newest first and hides sent and deleted ones', async () => {
    const [me, other] = [newUser(), newUser()];
    const later = '2026-01-01T00:00:02.000Z';
    await store.upsertLocalPost(post(me, 'p1'));
    await store.upsertLocalPost(post(me, 'p2', { createdAt: later }));
    await store.upsertLocalPost(post(other, 'p1'));
    const ids = async () =>
      (await store.listQueuedLocalPosts(me)).map((p) => p.clientPostId);
    expect(await ids()).toEqual(['p2', 'p1']);

    await store.updateLocalPostStatus(me, 'p1', 'sent', 'server-1');
    await store.updateLocalPostStatus(me, 'p1', 'sent');
    expect(await ids()).toEqual(['p2']);
    const all = await store.listLocalPosts(me);
    expect(all[1]).toMatchObject({ serverPostId: 'server-1', status: 'sent' });

    // An edit keeps the time the post was written.
    await store.upsertLocalPost(post(me, 'p2', { text: 'edited' }));
    expect((await store.listLocalPosts(me))[0]).toMatchObject({
      text: 'edited',
      createdAt: later,
    });
    await store.markLocalPostDeleted(me, 'p2');
    expect((await store.listLocalPosts(me)).map((p) => p.clientPostId)).toEqual(
      ['p1'],
    );
    expect(await ids()).toEqual([]);
    expect(await store.listQueuedLocalPosts(other)).toHaveLength(1);
  });

  it('replaces the files of one post and keeps their order', async () => {
    const [me, other] = [newUser(), newUser()];
    await store.replaceLocalPostMedia(me, 'p1', [media(me, 'old')]);
    await store.replaceLocalPostMedia(other, 'p1', [media(other, 'a')]);
    const rows = [media(me, 'z'), media(me, 'a', { durationSeconds: 1.5 })];
    await store.replaceLocalPostMedia(me, 'p1', rows);
    expect(await store.listLocalPostMedia(me, 'p1')).toEqual(rows);

    await store.setLocalPostMediaRemoteUrl(other, `${me}-z`, 'https://no');
    await store.setLocalPostMediaRemoteUrl(me, `${me}-z`, 'https://yes');
    const [first, second] = await store.listLocalPostMedia(me, 'p1');
    expect([first?.remoteUrl, second?.remoteUrl]).toEqual([
      'https://yes',
      null,
    ]);
    await store.replaceLocalPostMedia(me, 'p1', []);
    expect(await store.listLocalPostMedia(me, 'p1')).toEqual([]);
    expect(await store.listLocalPostMedia(other, 'p1')).toHaveLength(1);
  });
});

describe('files kept by the browser', () => {
  // Stands in for a Blob; IndexedDB copies it the same way.
  const video = { size: 7 } as Blob;
  const row = (userId: string, localUri: string | null) => ({
    id: `${userId}-v`,
    clientPostId: 'p1',
    userId,
    mediaType: 'VIDEO',
    localUri,
    remoteUrl: null,
    durationSeconds: 4,
  });

  it('keeps the video of a waiting post across a page load', async () => {
    const me = newUser();
    const before = createPage();
    const first = createIndexedDbStore(createWebDatabase(), before.files);
    await first.replaceLocalPostMedia(me, 'p1', [
      row(me, before.files.url(video)),
    ]);

    const after = createPage();
    const second = createIndexedDbStore(createWebDatabase(), after.files);
    const [found] = await second.listLocalPostMedia(me, 'p1');
    expect(await after.files.read(found!.localUri!)).toEqual(video);
    // Listing again must not open the file again.
    await second.listLocalPostMedia(me, 'p1');
    expect(after.open.size).toBe(1);

    // Sent: the copy is dropped.
    await second.replaceLocalPostMedia(me, 'p1', [row(me, null)]);
    expect(after.open.size).toBe(0);
    expect(await second.listLocalPostMedia(me, 'p1')).toEqual([row(me, null)]);
  });

  it('keeps the file of a waiting story until it is discarded', async () => {
    const before = createPage();
    const uri = await createWebStoryFiles(
      createWebDatabase(),
      before.files,
    ).keep(before.files.url(video), 'story-1');

    const after = createPage();
    const files = createWebStoryFiles(createWebDatabase(), after.files);
    const url = await files.open(uri);
    expect(await after.files.read(url!)).toEqual(video);
    expect(await files.open(uri)).toBe(url);
    files.discard(uri);
    expect(await files.open(uri)).toBeNull();
  });
});
