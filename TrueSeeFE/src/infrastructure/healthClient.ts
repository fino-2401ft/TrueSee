import type { HealthOutcome } from '../domain/connectionState';

export const HEALTH_TIMEOUT_MS = 10_000;

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'json'>>;

function getFallbackApiBaseUrl(apiBaseUrl: string): string | undefined {
  try {
    const url = new URL(apiBaseUrl);
    if (url.hostname === '127.0.0.1') return undefined;
    url.hostname = '127.0.0.1';
    return url.toString();
  } catch {
    return undefined;
  }
}

export function createHealthClient(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): () => Promise<HealthOutcome> {
  const fallbackBaseUrl = getFallbackApiBaseUrl(apiBaseUrl);
  return async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    try {
      const response = await fetchImpl(`${apiBaseUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      return { kind: 'response', status: response.status, body };
    } catch {
      const isTimeout = controller.signal.aborted;

      if (fallbackBaseUrl) {
        // Retry once using 127.0.0.1 (often works with adb reverse).
        const fallbackController = new AbortController();
        const fallbackTimer = setTimeout(
          () => fallbackController.abort(),
          HEALTH_TIMEOUT_MS,
        );
        try {
          const response = await fetchImpl(`${fallbackBaseUrl}/health`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: fallbackController.signal,
          });

          let body: unknown;
          try {
            body = await response.json();
          } catch {
            body = undefined;
          }

          return { kind: 'response', status: response.status, body };
        } catch {
          return isTimeout ? { kind: 'timeout' } : { kind: 'networkError' };
        } finally {
          clearTimeout(fallbackTimer);
        }
      }

      return isTimeout ? { kind: 'timeout' } : { kind: 'networkError' };
    } finally {
      clearTimeout(timer);
    }
  };
}
