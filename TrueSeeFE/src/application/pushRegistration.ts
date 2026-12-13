import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { createDevicesApi } from '../infrastructure/devicesApi';
import {
  currentPushPlatform,
  ensurePushPermissions,
  getExpoPushToken,
} from '../infrastructure/pushNotifications';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;
type DevicesApi = ReturnType<typeof createDevicesApi>;

let lastTokenId: string | null = null;

export function createPushRegistration(
  authorizedFetch: AuthFetch,
  devicesApi: DevicesApi,
) {
  async function register(): Promise<void> {
    const ok = await ensurePushPermissions();
    if (!ok) return;
    const token = await getExpoPushToken();
    if (!token) return;
    const result = await authorizedFetch((access) =>
      devicesApi.register(access, token, currentPushPlatform()),
    );
    if (result.kind === 'ok') {
      lastTokenId = result.data.id;
    }
  }

  async function revoke(): Promise<void> {
    if (!lastTokenId) return;
    const id = lastTokenId;
    lastTokenId = null;
    await authorizedFetch((access) => devicesApi.revoke(access, id));
  }

  return { register, revoke };
}
