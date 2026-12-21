import type { StoredSession } from '../../src/domain/auth';
import { createPlatform } from '../../src/infrastructure/platform.web';
import { ensurePushPermissions } from '../../src/infrastructure/pushNotifications.web';

jest.mock('../../assets/models/truesee_b0.onnx', () => 1);
jest.mock('../../assets/models/face_yunet.onnx', () => 2);
// The web platform must load without any native module.
jest.mock('@livekit/react-native', () => {
  throw new Error('native module loaded on the web');
});
jest.mock('expo-sqlite', () => {
  throw new Error('native module loaded on the web');
});
jest.mock('onnxruntime-react-native', () => {
  throw new Error('native module loaded on the web');
});
jest.mock('@react-native-ml-kit/face-detection', () => {
  throw new Error('native module loaded on the web');
});
jest.mock('expo-secure-store', () => {
  throw new Error('native module loaded on the web');
});

const session = {
  accessToken: 'a',
  accessExpiresAt: '2026-12-22T10:00:00.000Z',
  user: { id: 'u1', email: 'u1@example.test' },
} as StoredSession;

const API = 'https://truesee.test/api/v1';
const setItem = jest.fn();

beforeAll(() => {
  const stub = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true });
  stub(
    'BroadcastChannel',
    class {
      postMessage = jest.fn();
    },
  );
  stub('navigator', {
    locks: { request: (_name: string, task: () => unknown) => task() },
  });
  stub('localStorage', { getItem: () => null, setItem, removeItem: jest.fn() });
  stub('fetch', () => Promise.reject(new Error('offline')));
});

describe('web platform', () => {
  it('keeps the session in memory only', async () => {
    const { sessionStore } = createPlatform(API);
    await sessionStore.save(session);
    expect(await sessionStore.load()).toBe(session);
    // A new page load starts without it.
    expect(await createPlatform(API).sessionStore.load()).toBeNull();
    expect(setItem).not.toHaveBeenCalled();
    await sessionStore.clear();
    expect(await sessionStore.load()).toBeNull();
  });

  it('never asks for the notification permission', async () => {
    expect(await ensurePushPermissions()).toBe(false);
  });
});
