import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { createDevicesApi } from '../infrastructure/devicesApi';
import {
  currentPushPlatform,
  ensurePushPermissions,
  getPushToken,
} from '../infrastructure/pushNotifications';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;
type DevicesApi = ReturnType<typeof createDevicesApi>;

/**
 * Tells the server where to reach this device. The server forgets the device
 * when its session ends, so signing out needs no call from here.
 */
export function createPushRegistration(
  authorizedFetch: AuthFetch,
  devicesApi: DevicesApi,
) {
  let running: Promise<boolean> | null = null;

  async function attempt(): Promise<boolean> {
    if (!(await ensurePushPermissions())) return false;
    const token = await getPushToken();
    if (!token) return false;
    const result = await authorizedFetch((access) =>
      devicesApi.register(access, token, currentPushPlatform()),
    );
    return result.kind === 'ok';
  }

  /** True once the server knows this device; try again later otherwise. */
  function register(): Promise<boolean> {
    running ??= attempt()
      .catch(() => false)
      .finally(() => {
        running = null;
      });
    return running;
  }

  return { register };
}
