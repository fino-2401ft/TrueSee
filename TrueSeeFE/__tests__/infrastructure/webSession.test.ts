import type { StoredSession } from '../../src/domain/auth';
import type { FetchLike } from '../../src/infrastructure/authApi';
import { createAuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import { createWebAuthApi } from '../../src/infrastructure/webAuthApi';
import {
  createWebSessionStore,
  type TabMessage,
} from '../../src/infrastructure/webSessionStore';

const API = 'https://truesee.test/api/v1';

function sessionOf(userId: string, token: string, minute = 0): StoredSession {
  return {
    accessToken: token,
    accessExpiresAt: `2026-12-22T10:${String(minute).padStart(2, '0')}:00.000Z`,
    refreshToken: '',
    refreshExpiresAt: '',
    user: { id: userId, email: `${userId}@example.test` },
  };
}

/** Tabs of one browser: a shared lock and a channel between them. */
function createBrowser(restore: () => Promise<StoredSession | null>) {
  const listeners: ((message: TabMessage) => void)[] = [];
  let lock: Promise<unknown> = Promise.resolve();
  return {
    openTab(restoreTab = restore) {
      const reload = jest.fn();
      let own: ((message: TabMessage) => void) | null = null;
      const store = createWebSessionStore({
        restore: restoreTab,
        exclusive: (task) => {
          const run = lock.then(task);
          lock = run.catch(() => undefined);
          return run;
        },
        publish: (message) =>
          listeners.filter((l) => l !== own).forEach((l) => l(message)),
        subscribe: (listener) => {
          own = listener;
          listeners.push(listener);
        },
        reload,
      });
      return { store, reload };
    },
  };
}

describe('web session store', () => {
  it('restores once per page load', async () => {
    const restore = jest.fn().mockResolvedValue(sessionOf('u1', 'a'));
    const { store } = createBrowser(restore).openTab();
    await Promise.all([store.load(), store.load()]);
    expect((await store.load())?.accessToken).toBe('a');
    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('gives a new access token to the other tabs, but never an older one', async () => {
    const browser = createBrowser(() =>
      Promise.resolve(sessionOf('u1', 'a', 1)),
    );
    const first = browser.openTab();
    const second = browser.openTab();
    await first.store.load();
    await second.store.load();
    await first.store.save(sessionOf('u1', 'b', 5));
    expect((await second.store.load())?.accessToken).toBe('b');
    await second.store.save(sessionOf('u1', 'old', 2));
    expect((await first.store.load())?.accessToken).toBe('b');
  });

  it('starts a tab again when another tab signs out or changes the account', async () => {
    const browser = createBrowser(() => Promise.resolve(sessionOf('u1', 'a')));
    const first = browser.openTab();
    const second = browser.openTab();
    const signedOut = browser.openTab(() => Promise.resolve(null));
    await first.store.load();
    await second.store.load();
    await signedOut.store.load();
    await first.store.clear();
    expect(second.reload).toHaveBeenCalledTimes(1);
    await first.store.save(sessionOf('u2', 'x'));
    expect(second.reload).toHaveBeenCalledTimes(2);
    expect(signedOut.reload).not.toHaveBeenCalled();
  });

  it('refreshes once for two tabs whose token expired together', async () => {
    const browser = createBrowser(() => Promise.resolve(sessionOf('u1', 'a')));
    const refresh = jest.fn(() =>
      Promise.resolve({
        ok: true as const,
        data: {
          accessToken: 'b',
          accessTokenExpiresAt: '2026-12-22T11:00:00.000Z',
          refreshToken: '',
          refreshTokenExpiresAt: '',
          userId: 'u1',
        },
      }),
    );
    // Each tab is its own page, with its own copy of the module.
    const tabs = [browser.openTab(), browser.openTab()].map(({ store }) => {
      let create = createAuthorizedFetch;
      jest.isolateModules(() => {
        create = jest.requireActual<
          typeof import('../../src/infrastructure/authorizedFetch')
        >('../../src/infrastructure/authorizedFetch').createAuthorizedFetch;
      });
      return create({ authApi: { refresh } as never, sessionStore: store });
    });
    const call = (token: string) =>
      Promise.resolve(
        token === 'b'
          ? { ok: true as const, data: 'done' }
          : {
              ok: false as const,
              error: { kind: 'api' as const, status: 401, code: 'X' },
            },
      );
    const results = await Promise.all(tabs.map((fetch) => fetch(call)));
    expect(results).toEqual([
      { kind: 'ok', data: 'done' },
      { kind: 'ok', data: 'done' },
    ]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('never continues as another account', async () => {
    const { store } = createBrowser(() =>
      Promise.resolve(sessionOf('u1', 'a')),
    ).openTab();
    const authApi = {
      refresh: () =>
        Promise.resolve({
          ok: true,
          data: { accessToken: 'b', accessTokenExpiresAt: '', userId: 'u2' },
        }),
    } as never;
    const call = jest.fn().mockResolvedValue({
      ok: false,
      error: { kind: 'api', status: 401, code: 'X' },
    });
    const run = createAuthorizedFetch({ authApi, sessionStore: store });
    expect(await run(call)).toEqual({ kind: 'rejected' });
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe('web auth API', () => {
  const user = { id: 'u1', email: 'u1@example.test' };
  const answer = (status: number, body?: unknown) =>
    Promise.resolve({
      status,
      ok: status < 300,
      headers: new Headers(),
      json: () => Promise.resolve(body),
      text: () => Promise.resolve(''),
    });

  function setup(handler: (path: string) => ReturnType<FetchLike>) {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
    const fetchImpl = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(
      (url) => handler(url.replace(`${API}/auth/web/`, '')),
    );
    return {
      api: createWebAuthApi(API, storage, fetchImpl),
      fetchImpl,
      values,
    };
  }

  const tokens = { accessToken: 'secret-access', accessTokenExpiresAt: 't' };

  it('sends the cookie and the header the server asks for', async () => {
    const { api, fetchImpl, values } = setup(() =>
      answer(200, { user, tokens }),
    );
    expect((await api.login('u1@example.test', 'Password1')).ok).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${API}/auth/web/login`);
    expect(init.credentials).toBe('include');
    expect(init.headers).toMatchObject({ 'X-TrueSee-Web': '1' });
    // No token may reach the browser's storage.
    expect([...values.values()].join()).not.toContain('secret');
  });

  it('finishes a sign-out that could not reach the server', async () => {
    let online = false;
    const paths: string[] = [];
    const { api } = setup((path) => {
      if (!online) return Promise.reject(new Error('offline'));
      paths.push(path);
      return path === 'refresh' ? answer(200, { user, tokens }) : answer(204);
    });
    expect((await api.logout('a')).ok).toBe(false);
    online = true;
    expect(await api.restore()).toBeNull();
    expect(paths).toEqual(['refresh', 'logout']);
    // Done: the next page load is an ordinary one.
    expect((await api.restore())?.user).toEqual(user);
  });
});
