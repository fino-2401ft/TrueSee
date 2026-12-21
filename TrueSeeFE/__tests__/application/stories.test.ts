import { createStoriesUseCases } from '../../src/application/stories';
import type { MediaPickResult } from '../../src/application/mediaPorts';
import type { AuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import { createStoryQueue } from '../../src/application/storyQueue';
import type { AuthorizedOutcome } from '../../src/infrastructure/authorizedFetch';
import type { StoryDraft, StoryGroup } from '../../src/domain/story';
import { createFakeConnectivity, createFakeStore } from './syncFakes';

const authorizedFetch = (async (call) => {
  const result = await call('token');
  if (result.ok) return { kind: 'ok', data: result.data };
  if (result.error.kind !== 'api') return { kind: 'offline' };
  return { kind: 'failed', status: result.error.status };
}) as AuthorizedFetch;

const groups = [
  {
    author: { id: 'kenji' },
    stories: [
      { id: 's1', isSeen: false, expiresAt: '2999-01-01T00:00:00.000Z' },
    ],
  },
] as unknown as StoryGroup[];

function setup(picked: MediaPickResult = { kind: 'cancelled' }) {
  let userId = 'maya';
  const ok = { ok: true as const, data: undefined };
  const api = {
    list: jest.fn().mockResolvedValue({ ok: true, data: { items: groups } }),
    create: jest.fn().mockResolvedValue({ ok: true, data: { id: 'new' } }),
    remove: jest.fn().mockResolvedValue(ok),
    view: jest.fn().mockResolvedValue(ok),
    react: jest.fn().mockResolvedValue(ok),
    removeReaction: jest.fn().mockResolvedValue(ok),
  };
  const uploadMedia = jest
    .fn<Promise<AuthorizedOutcome<string>>, [{ uri: string }]>()
    .mockResolvedValue({ kind: 'ok', data: 'https://cdn.test/a.jpg' });
  const fake = createFakeStore();
  const net = createFakeConnectivity();
  const kept = new Set<string>();
  const queue = createStoryQueue({
    authorizedFetch,
    storiesApi: api,
    uploadMedia,
    store: fake.store,
    files: {
      keep: (_uri, name) => {
        kept.add(`kept:${name}`);
        return Promise.resolve(`kept:${name}`);
      },
      open: (uri) => Promise.resolve(kept.has(uri) ? uri : null),
      discard: (uri) => kept.delete(uri),
    },
    connectivity: net.connectivity,
    getUserId: () => userId,
  });
  const stories = createStoriesUseCases({
    authorizedFetch,
    storiesApi: api,
    picker: {
      pickImage: () => Promise.resolve(picked),
      pickVideo: () => Promise.resolve(picked),
    },
    uploadMedia,
    getUserId: () => userId,
    getAuthor: () => ({
      id: userId,
      username: userId,
      displayName: null,
      avatarUrl: null,
    }),
    queue,
  });
  return {
    stories,
    queue,
    queued: fake.queue,
    kept,
    net,
    api,
    uploadMedia,
    switchUser: (id: string) => {
      userId = id;
    },
  };
}

describe('stories', () => {
  it('keeps the list for the viewer, but not for another account', async () => {
    const { stories, switchUser } = setup();
    await stories.list();
    expect(stories.cached()).toHaveLength(1);
    switchUser('kenji');
    expect(stories.cached()).toEqual([]);
  });

  it('remembers seen stories and reactions', async () => {
    const { stories, api } = setup();
    await stories.list();
    await stories.markViewed('s1');
    await stories.react('s1', '🔥');
    expect(stories.cached()[0]?.stories[0]).toMatchObject({
      isSeen: true,
      myReaction: '🔥',
    });
    await stories.react('s1', null);
    expect(api.removeReaction).toHaveBeenCalledWith('token', 's1');
    expect(stories.cached()[0]?.stories[0]?.myReaction).toBeNull();
  });

  it('treats a closed picker as nothing picked', async () => {
    const { stories } = setup();
    await expect(stories.pick('IMAGE')).resolves.toEqual({
      kind: 'ok',
      data: null,
    });
  });

  it('refuses videos over 30 seconds', async () => {
    const { stories } = setup({
      kind: 'picked',
      media: { uri: 'file:///v.mp4', durationSeconds: 31 },
    });
    await expect(stories.pick('VIDEO')).resolves.toMatchObject({
      kind: 'error',
    });
  });

  it('uploads, then shares with trimmed text and a stable id', async () => {
    const { stories, api, uploadMedia } = setup({
      kind: 'picked',
      media: { uri: 'file:///p.jpg', mimeType: 'image/png', base64: 'QUJD' },
    });
    const picked = await stories.pick('IMAGE');
    if (picked.kind !== 'ok' || !picked.data) throw new Error('not picked');
    const text = { caption: ' Golden hour ', location: '  ' };
    await stories.share(picked.data, text);
    await stories.share(picked.data, text);
    expect(uploadMedia).toHaveBeenCalledWith({
      mediaType: 'IMAGE',
      uri: 'data:image/png;base64,QUJD',
    });
    const bodies = api.create.mock.calls.map((c) => (c as [string, object])[1]);
    expect(bodies[0]).toMatchObject({
      mediaUrl: 'https://cdn.test/a.jpg',
      caption: 'Golden hour',
      location: undefined,
    });
    expect(bodies[1]).toEqual(bodies[0]);
  });

  it('does not create or keep a story when the file is refused', async () => {
    const t = setup();
    t.uploadMedia.mockResolvedValue({ kind: 'failed', status: 400 });
    const out = await t.stories.share(draft, NO_TEXT);
    expect(out).toMatchObject({ kind: 'error' });
    expect(t.api.create).not.toHaveBeenCalled();
    expect(t.queued).toHaveLength(0);
  });
});

const draft: StoryDraft = {
  clientStoryId: 'c1',
  mediaType: 'IMAGE',
  previewUri: 'file:///cache/p.jpg',
  uploadUri: 'data:image/jpeg;base64,QUJD',
};
const NO_TEXT = { caption: '', location: '' };
const NETWORK_DOWN = { ok: false, error: { kind: 'network' } };

describe('stories shared without a connection', () => {
  async function shareOffline() {
    const t = setup();
    t.net.goOffline();
    t.uploadMedia.mockResolvedValueOnce({ kind: 'offline' });
    const out = await t.stories.share(draft, { caption: 'Hi', location: '' });
    return { ...t, out };
  }
  const myStories = (groups: StoryGroup[]) =>
    groups.find((g) => g.author.id === 'maya')?.stories ?? [];

  it('keeps the story and shows it first, also when the list fails', async () => {
    const t = await shareOffline();
    expect(t.out).toMatchObject({ kind: 'ok', data: { syncStatus: 'queued' } });
    t.api.list.mockResolvedValue(NETWORK_DOWN);
    const list = await t.stories.list();
    if (list.kind !== 'ok') throw new Error('no list');
    expect(list.data).toHaveLength(1);
    expect(myStories(list.data)).toMatchObject([
      { id: 'c1', mediaUrl: 'kept:c1', caption: 'Hi', syncStatus: 'queued' },
    ]);
  });

  it('updates what the home row shows without asking the server', async () => {
    const t = await shareOffline();
    expect(myStories(t.stories.cached())).toMatchObject([{ id: 'c1' }]);
    await t.stories.remove('c1');
    expect(t.stories.cached()).toEqual([]);
    expect(t.api.list).not.toHaveBeenCalled();
  });

  it('sends it once the connection is back and then deletes the copy', async () => {
    const t = await shareOffline();
    const changed = jest.fn();
    t.stories.onQueueChanged(changed);
    t.net.goOnline();
    await t.queue.flush();
    expect(t.uploadMedia).toHaveBeenLastCalledWith({
      mediaType: 'IMAGE',
      uri: 'kept:c1',
    });
    expect(t.api.create).toHaveBeenCalledWith(
      'token',
      expect.objectContaining({ clientStoryId: 'c1', caption: 'Hi' }),
    );
    expect(t.queued).toHaveLength(0);
    expect(t.kept.size).toBe(0);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('does not upload again when only the last step failed', async () => {
    const t = setup();
    t.api.create.mockResolvedValueOnce(NETWORK_DOWN);
    await t.stories.share(draft, NO_TEXT);
    await t.queue.flush();
    expect(t.uploadMedia).toHaveBeenCalledTimes(1);
    expect(t.api.create).toHaveBeenLastCalledWith(
      'token',
      expect.objectContaining({ mediaUrl: 'https://cdn.test/a.jpg' }),
    );
    expect(t.queued).toHaveLength(0);
  });

  it('remembers an upload made in the background', async () => {
    const t = await shareOffline();
    t.net.goOnline();
    t.api.create.mockResolvedValueOnce(NETWORK_DOWN);
    await t.queue.flush();
    await t.queue.flush();
    // One failed attempt while offline, one real upload.
    expect(t.uploadMedia).toHaveBeenCalledTimes(2);
    expect(t.queued).toHaveLength(0);
  });

  it('shows a refused story as failed and lets the person retry', async () => {
    const t = await shareOffline();
    t.net.goOnline();
    t.api.create.mockResolvedValueOnce({
      ok: false,
      error: { kind: 'api', status: 400, code: 'VALIDATION_FAILED' },
    });
    await t.queue.flush();
    const list = await t.stories.list();
    expect(list.kind === 'ok' && myStories(list.data)).toMatchObject([
      { syncStatus: 'failed' },
    ]);
    await t.stories.retry('c1');
    expect(t.queued).toHaveLength(0);
  });

  it('gives up when the saved file is gone', async () => {
    const t = await shareOffline();
    t.kept.clear();
    t.net.goOnline();
    await t.queue.flush();
    expect(t.queued[0]).toMatchObject({ status: 'failed' });
    expect(t.api.create).not.toHaveBeenCalled();
  });

  it('deletes a waiting story without asking the server', async () => {
    const t = await shareOffline();
    await expect(t.stories.remove('c1')).resolves.toMatchObject({ kind: 'ok' });
    expect(t.queued).toHaveLength(0);
    expect(t.kept.size).toBe(0);
    expect(t.api.remove).not.toHaveBeenCalled();
  });

  it('deletes a story on the server when it was deleted while being sent', async () => {
    const t = await shareOffline();
    t.net.goOnline();
    t.api.create.mockImplementationOnce(async () => {
      await t.stories.remove('c1');
      return { ok: true, data: { id: 'new' } };
    });
    await t.queue.flush();
    expect(t.api.remove).toHaveBeenCalledWith('token', 'new');
  });

  it('uses the server id for a story sent while it was on screen', async () => {
    const t = await shareOffline();
    t.net.goOnline();
    await t.queue.flush();
    await t.stories.remove('c1');
    expect(t.api.remove).toHaveBeenCalledWith('token', 'new');
  });

  it('does not show waiting stories to another account', async () => {
    const t = await shareOffline();
    t.switchUser('kenji');
    const list = await t.stories.list();
    expect(
      list.kind === 'ok' &&
        list.data.flatMap((g) => g.stories).some((s) => s.syncStatus),
    ).toBe(false);
  });
});
