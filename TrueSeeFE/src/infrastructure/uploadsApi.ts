import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  uploadUrl: string;
}

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'headers' | 'json' | 'text'>>;

async function parseError(
  response: Pick<Response, 'status' | 'headers' | 'json'>,
): Promise<AuthApiError> {
  let code = 'UNKNOWN';
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    if (body.error?.code) code = body.error.code;
  } catch {
    // keep UNKNOWN
  }
  return { kind: 'api', status: response.status, code };
}

async function requestJson<T>(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
): Promise<AuthApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (!response.ok) {
      return { ok: false, error: await parseError(response) };
    }
    return { ok: true, data: (await response.json()) as T };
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
}

export interface UploadsApi {
  createAvatarSignature(
    accessToken: string,
  ): Promise<AuthApiResult<UploadSignature>>;
  createPostMediaSignature(
    accessToken: string,
  ): Promise<AuthApiResult<UploadSignature>>;
  createPostVideoSignature(
    accessToken: string,
  ): Promise<AuthApiResult<UploadSignature>>;
  createChatMediaSignature(
    accessToken: string,
    purpose: 'chat_image' | 'chat_video',
  ): Promise<AuthApiResult<UploadSignature>>;
}

export function createUploadsApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): UploadsApi {
  return {
    async createAvatarSignature(accessToken) {
      const url = `${apiBaseUrl}/uploads/signature`;

      return requestJson<UploadSignature>(fetchImpl, url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ purpose: 'avatar' }),
      });
    },
    async createPostMediaSignature(accessToken) {
      const url = `${apiBaseUrl}/uploads/signature`;

      return requestJson<UploadSignature>(fetchImpl, url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ purpose: 'post_media' }),
      });
    },
    async createPostVideoSignature(accessToken) {
      const url = `${apiBaseUrl}/uploads/signature`;

      return requestJson<UploadSignature>(fetchImpl, url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ purpose: 'post_video' }),
      });
    },
    async createChatMediaSignature(accessToken, purpose) {
      const url = `${apiBaseUrl}/uploads/signature`;

      return requestJson<UploadSignature>(fetchImpl, url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ purpose }),
      });
    },
  };
}
