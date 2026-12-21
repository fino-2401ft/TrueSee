import type { StoredSession } from '../domain/auth';
import type { SessionStore } from './secureSessionStore';

export type TabMessage =
  | { kind: 'session'; session: StoredSession }
  | { kind: 'cleared'; userId: string };

export interface WebSessionStoreDeps {
  restore(): Promise<StoredSession | null>;
  /** Runs the task while no other tab runs one. */
  exclusive<T>(task: () => Promise<T>): Promise<T>;
  /** Reaches the other tabs only, never this one. */
  publish(message: TabMessage): void;
  subscribe(listener: (message: TabMessage) => void): void;
  /** Starts the page again with the session of the cookie. */
  reload(): void;
}

/**
 * The session of the web app, in memory only. All tabs share one server
 * session, so they also share its access token: a refresh in one tab ends the
 * token the others hold.
 */
export function createWebSessionStore(deps: WebSessionStoreDeps): SessionStore {
  let session: StoredSession | null = null;
  let restored: Promise<void> | null = null;

  deps.subscribe((message) => {
    if (!session) return;
    if (message.kind === 'cleared') {
      if (message.userId === session.user.id) deps.reload();
      return;
    }
    const next = message.session;
    // The cookie now belongs to someone else; never act for both.
    if (next.user.id !== session.user.id) deps.reload();
    else if (next.accessExpiresAt >= session.accessExpiresAt) session = next;
  });

  return {
    exclusive: (task) => deps.exclusive(task),
    async load() {
      restored ??= deps.exclusive(async () => {
        const found = await deps.restore();
        // Signing in can be faster than a slow restore.
        if (!found || session) return;
        session = found;
        deps.publish({ kind: 'session', session: found });
      });
      await restored;
      return session;
    },
    save(next) {
      session = next;
      deps.publish({ kind: 'session', session: next });
      return Promise.resolve();
    },
    clear() {
      if (session) {
        deps.publish({ kind: 'cleared', userId: session.user.id });
      }
      session = null;
      return Promise.resolve();
    },
  };
}

/** Connects the store to the browser. */
export function createBrowserSessionStore(
  restore: () => Promise<StoredSession | null>,
): SessionStore {
  const channel = new BroadcastChannel('truesee.session');
  return createWebSessionStore({
    restore,
    exclusive: (task) => navigator.locks.request('truesee.session', task),
    publish: (message) => channel.postMessage(message),
    subscribe: (listener) => {
      channel.onmessage = (event: MessageEvent<TabMessage>) =>
        listener(event.data);
    },
    reload: () => window.location.reload(),
  });
}
