import type { StoredSession } from '../../src/domain/auth';
import { createPlatform } from '../../src/infrastructure/platform.web';
import { ensurePushPermissions } from '../../src/infrastructure/pushNotifications.web';

// The web platform must load without any native module.
jest.mock('@livekit/react-native', () => {
  throw new Error('native module loaded on the web');
});
jest.mock('expo-sqlite', () => {
  throw new Error('native module loaded on the web');
});
jest.mock('expo-secure-store', () => {
  throw new Error('native module loaded on the web');
});

const session = { accessToken: 'a' } as StoredSession;

describe('web platform', () => {
  it('keeps the session in memory only', async () => {
    const { sessionStore } = createPlatform();
    await sessionStore.save(session);
    expect(await sessionStore.load()).toBe(session);
    // A new page load starts without it.
    expect(await createPlatform().sessionStore.load()).toBeNull();
    await sessionStore.clear();
    expect(await sessionStore.load()).toBeNull();
  });

  it('fails clearly for parts that have no web version yet', () => {
    const { localStore } = createPlatform();
    expect(() => localStore.listLocalPosts('user')).toThrow(
      'Local storage is not available on the web yet (listLocalPosts).',
    );
  });

  it('never asks for the notification permission', async () => {
    expect(await ensurePushPermissions()).toBe(false);
  });
});
