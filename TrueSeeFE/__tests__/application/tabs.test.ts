import { createMessengerSync } from '../../src/application/messengerSync';
import { createEmitter } from '../../src/application/syncEvents';
import { createStoryQueue } from '../../src/application/storyQueue';
import type { Tabs } from '../../src/application/tabs';
import type { AuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import { createWebTabs } from '../../src/infrastructure/webTabs';
import { createFakeConnectivity, createFakeStore, USER_ID } from './syncFakes';

const authorizedFetch = (async (call) => {
  const result = await call('token');
  return result.ok ? { kind: 'ok', data: result.data } : { kind: 'offline' };
}) as AuthorizedFetch;

/** What the tabs of one browser share. */
function createBrowser(): Tabs {
  const locks = new Map<string, Promise<unknown>>();
  const emitters = new Map<string, unknown>();
  return {
    exclusive(name, task) {
      const run = (locks.get(name) ?? Promise.resolve()).then(task);
      locks.set(
        name,
        run.catch(() => undefined),
      );
      return run;
    },
    emitter<T>(name: string) {
      if (!emitters.has(name)) emitters.set(name, createEmitter<T>());
      return emitters.get(name) as ReturnType<typeof createEmitter<T>>;
    },
  };
}

describe('two tabs with one queue', () => {
  it('send a waiting message once and both show it as sent', async () => {
    const browser = createBrowser();
    const fake = createFakeStore();
    const send = jest.fn(async (_token, conversationId: string) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return {
        ok: true,
        data: { id: 's1', conversationId, clientMessageId: 'cm1', media: [] },
      };
    });
    const api = {
      send,
      sync: () =>
        Promise.resolve({ ok: true, data: { items: [], nextCursor: null } }),
    };
    const openTab = () => {
      const sync = createMessengerSync(
        authorizedFetch,
        api as never,
        fake.store,
        () => USER_ID,
        createFakeConnectivity().connectivity,
        undefined,
        browser,
      );
      const events: unknown[] = [];
      sync.subscribe((event) => events.push(event));
      return { sync, events };
    };
    const [first, second] = [openTab(), openTab()];
    fake.enqueue('MESSAGE_SEND', {
      conversationId: 'c1',
      input: { clientMessageId: 'cm1', kind: 'TEXT', body: 'a' },
    });

    await Promise.all([first.sync.flush(), second.sync.flush()]);

    expect(send).toHaveBeenCalledTimes(1);
    expect(fake.queue).toEqual([]);
    expect(first.events).toEqual([expect.objectContaining({ kind: 'sent' })]);
    expect(second.events).toEqual(first.events);
  });

  it('delete a story that the other tab is sending', async () => {
    const browser = createBrowser();
    const fake = createFakeStore();
    let answer: (story: unknown) => void = () => undefined;
    const storiesApi = {
      create: jest.fn(
        () =>
          new Promise((resolve) => {
            answer = (data) => resolve({ ok: true, data });
          }),
      ),
      remove: jest.fn().mockResolvedValue({ ok: true, data: undefined }),
    };
    const openTab = () =>
      createStoryQueue({
        authorizedFetch,
        storiesApi: storiesApi as never,
        uploadMedia: () => Promise.resolve({ kind: 'ok', data: 'https://a' }),
        store: fake.store,
        files: {
          keep: (uri) => Promise.resolve(uri),
          open: (uri) => Promise.resolve(uri),
          discard: jest.fn(),
        },
        connectivity: createFakeConnectivity().connectivity,
        getUserId: () => USER_ID,
        tabs: browser,
      });
    const [first, second] = [openTab(), openTab()];
    for (const clientStoryId of ['kept', 'deleted']) {
      await first.add(
        USER_ID,
        { clientStoryId, mediaType: 'IMAGE', previewUri: 'a', uploadUri: 'a' },
        {},
      );
    }
    const flushed = first.flush();
    const nextRequest = async (count: number) => {
      while (storiesApi.create.mock.calls.length < count) {
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
    };
    await nextRequest(1);
    answer({ id: 'server-kept' });
    await nextRequest(2);
    await second.remove(USER_ID, 'deleted');
    answer({ id: 'server-deleted' });
    await flushed;

    expect(storiesApi.remove).toHaveBeenCalledTimes(1);
    expect(storiesApi.remove).toHaveBeenCalledWith('token', 'server-deleted');
    // A screen of the other tab may still use the client id.
    expect(second.serverId('kept')).toBe('server-kept');
  });
});

describe('web tabs', () => {
  it('tells this tab and the others about an event once', () => {
    const channels: { onmessage?: (event: { data: unknown }) => void }[] = [];
    class FakeChannel {
      onmessage?: (event: { data: unknown }) => void;
      constructor() {
        channels.push(this);
      }
      postMessage(data: unknown): void {
        channels
          .filter((channel) => channel !== this)
          .forEach((channel) => channel.onmessage?.({ data }));
      }
    }
    const original = globalThis.BroadcastChannel;
    globalThis.BroadcastChannel = FakeChannel as never;
    try {
      const here = createWebTabs().emitter<string>('posts');
      const there = createWebTabs().emitter<string>('posts');
      const [seenHere, seenThere] = [jest.fn(), jest.fn()];
      here.subscribe(seenHere);
      there.subscribe(seenThere);
      here.emit('sent');
      expect(seenHere.mock.calls).toEqual([['sent']]);
      expect(seenThere.mock.calls).toEqual([['sent']]);
    } finally {
      globalThis.BroadcastChannel = original;
    }
  });
});
