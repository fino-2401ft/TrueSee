import type { ConfigResult } from './config';

const ORIGIN = /^https?:\/\/[^\s/]+$/;

/**
 * The web app calls the API on its own address: the server that serves the
 * page is the API, or passes `/api` on to it (Vercel). So the session cookie
 * always belongs to this site. The development server runs on another port of
 * the same computer, where the cookie works too.
 *
 * `socketOrigin` is set when the page's host cannot pass on WebSockets.
 */
export function webConfig(
  location: Pick<Location, 'protocol' | 'hostname' | 'origin'>,
  isDevelopment: boolean,
  socketOrigin: string | undefined,
): ConfigResult {
  if (socketOrigin && !ORIGIN.test(socketOrigin)) {
    return { ok: false, variable: 'EXPO_PUBLIC_SOCKET_ORIGIN' };
  }
  const server = isDevelopment
    ? `${location.protocol}//${location.hostname}:3000`
    : location.origin;
  return {
    ok: true,
    config: {
      apiBaseUrl: `${server}/api/v1`,
      socketUrl: socketOrigin || server,
      appEnv: isDevelopment ? 'development' : 'test',
    },
  };
}

export function readConfig(): ConfigResult {
  return webConfig(
    window.location,
    __DEV__,
    process.env.EXPO_PUBLIC_SOCKET_ORIGIN,
  );
}
