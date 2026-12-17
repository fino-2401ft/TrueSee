import { createAuthStore } from '../../src/application/authStore';
import { createRestoreSession } from '../../src/application/restoreSession';
import type { StoredSession } from '../../src/domain/auth';

const session: StoredSession = {
  accessToken: 'a',
  accessExpiresAt: '2026-01-01T00:00:00.000Z',
  refreshToken: 'r',
  refreshExpiresAt: '2026-01-08T00:00:00.000Z',
  user: {
    id: 'u1',
    email: 'user@example.com',
    username: 'user_one',
    displayName: 'User One',
    avatarUrl: 'https://example.com/a.jpg',
  },
};

function restoreWith(stored: StoredSession | null) {
  const authStore = createAuthStore();
  const restore = createRestoreSession(
    {
      load: () => Promise.resolve(stored),
      save: () => Promise.resolve(),
      clear: () => Promise.resolve(),
    },
    authStore,
  );
  return { authStore, restore };
}

describe('restoreSession', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('restores the whole stored profile, not only id and email', async () => {
    const { authStore, restore } = restoreWith(session);
    await restore();
    expect(authStore.getState().status).toBe('signedIn');
    expect(authStore.getState().user).toEqual(session.user);
  });

  it('signs out when nothing is stored', async () => {
    const { authStore, restore } = restoreWith(null);
    await restore();
    expect(authStore.getState().status).toBe('signedOut');
  });
});
