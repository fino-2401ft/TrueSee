import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type {
  PushPlatform,
  PushRegistration,
} from '../domain/pushRegistration';

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'headers' | 'json'>>;

async function parseError(
  response: Pick<Response, 'status' | 'headers' | 'json'>,
): Promise<AuthApiError> {
  let code = 'UNKNOWN';
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    if (body.error?.code) code = body.error.code;
  } catch {
    // keep
  }
  return { kind: 'api', status: response.status, code };
}

export function createDevicesApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): {
  register(
    accessToken: string,
    token: string,
    platform: PushPlatform,
  ): Promise<AuthApiResult<PushRegistration>>;
  revoke(accessToken: string, id: string): Promise<AuthApiResult<void>>;
} {
  return {
    async register(accessToken, token, platform) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
      try {
        const response = await fetchImpl(`${apiBaseUrl}/devices/push-tokens`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ token, platform }),
          signal: controller.signal,
        });
        if (!response.ok)
          return { ok: false, error: await parseError(response) };
        return { ok: true, data: (await response.json()) as PushRegistration };
      } catch {
        return {
          ok: false,
          error: controller.signal.aborted
            ? { kind: 'timeout' }
            : { kind: 'network' },
        };
      } finally {
        clearTimeout(timer);
      }
    },
    async revoke(accessToken, id) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
      try {
        const response = await fetchImpl(
          `${apiBaseUrl}/devices/push-tokens/${id}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: controller.signal,
          },
        );
        if (!response.ok && response.status !== 204) {
          return { ok: false, error: await parseError(response) };
        }
        return { ok: true, data: undefined };
      } catch {
        return {
          ok: false,
          error: controller.signal.aborted
            ? { kind: 'timeout' }
            : { kind: 'network' },
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
