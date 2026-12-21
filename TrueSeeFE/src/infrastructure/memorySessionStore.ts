import type { StoredSession } from '../domain/auth';
import type { SessionStore } from './secureSessionStore';

/** Forgets the session when the app or the browser tab closes. */
export function createMemorySessionStore(): SessionStore {
  let memory: StoredSession | null = null;
  return {
    save(session) {
      memory = session;
      return Promise.resolve();
    },
    load() {
      return Promise.resolve(memory);
    },
    clear() {
      memory = null;
      return Promise.resolve();
    },
  };
}
