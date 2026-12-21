import type { ConfigResult } from './config';

/**
 * The server that serves the web app is also its API. The development server
 * runs on another port of the same computer, so the session cookie still works.
 */
export function readConfig(): ConfigResult {
  const { protocol, hostname, origin } = window.location;
  const server = __DEV__ ? `${protocol}//${hostname}:3000` : origin;
  return {
    ok: true,
    config: {
      apiBaseUrl: `${server}/api/v1`,
      appEnv: __DEV__ ? 'development' : 'test',
    },
  };
}
