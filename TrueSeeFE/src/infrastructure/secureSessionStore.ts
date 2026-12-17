import type { StoredSession } from '../domain/auth';

export const SESSION_KEY = 'truesee.auth.session';

export interface SessionStore {
  save(session: StoredSession): Promise<void>;
  load(): Promise<StoredSession | null>;
  clear(): Promise<void>;
}

type SecureStoreModule = typeof import('expo-secure-store');

function isStoredSession(value: unknown): value is StoredSession {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const user = v.user as Record<string, unknown> | undefined;
  return (
    typeof v.accessToken === 'string' &&
    typeof v.accessExpiresAt === 'string' &&
    typeof v.refreshToken === 'string' &&
    typeof v.refreshExpiresAt === 'string' &&
    typeof user?.id === 'string' &&
    typeof user.email === 'string'
  );
}

function tryLoadSecureStore(): SecureStoreModule | null {
  try {
    // Expo Go / mismatched SDK can throw on import when the native module is absent.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as SecureStoreModule;
  } catch {
    return null;
  }
}

function createMemorySessionStore(): SessionStore {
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

function createNativeSecureSessionStore(
  SecureStore: SecureStoreModule,
): SessionStore {
  const options = {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  };

  return {
    async save(session) {
      await SecureStore.setItemAsync(
        SESSION_KEY,
        JSON.stringify(session),
        options,
      );
    },
    async load() {
      const raw = await SecureStore.getItemAsync(SESSION_KEY, options);
      if (!raw) return null;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!isStoredSession(parsed)) {
          await SecureStore.deleteItemAsync(SESSION_KEY, options);
          return null;
        }
        return parsed;
      } catch {
        await SecureStore.deleteItemAsync(SESSION_KEY, options);
        return null;
      }
    },
    async clear() {
      await SecureStore.deleteItemAsync(SESSION_KEY, options);
    },
  };
}

/** Prefers SecureStore; falls back to in-memory when native module is unavailable (e.g. Expo Go SDK mismatch). */
export function createSecureSessionStore(): SessionStore {
  const SecureStore = tryLoadSecureStore();
  if (!SecureStore) {
    return createMemorySessionStore();
  }
  return createNativeSecureSessionStore(SecureStore);
}
