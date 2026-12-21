import type { AppPlatform } from './platformTypes';
import { AUTH_TIMEOUT_MS } from './authApi';
import { notOnWebYet } from './notOnWebYet';
import { createWebAuthApi } from './webAuthApi';
import { createBrowserSessionStore } from './webSessionStore';

/** Runs once, before the first screen. The browser needs no setup. */
export function preparePlatform(): void {}

/**
 * The browser. Parts still marked notOnWebYet are added step by step, see
 * specs/010-web-client/tasks.md.
 */
export function createPlatform(apiBaseUrl: string): AppPlatform {
  const authApi = createWebAuthApi(apiBaseUrl, window.localStorage);
  return {
    authApi,
    sessionStore: createBrowserSessionStore(() => authApi.restore()),
    // The session comes from the server, not from this device.
    restoreTimeoutMs: AUTH_TIMEOUT_MS + 1_000,
    localStore: notOnWebYet('Local storage'),
    mediaPicker: notOnWebYet('Choosing media'),
    mediaUploader: notOnWebYet('Uploading media'),
    storyFiles: notOnWebYet('Story files'),
    deepfakeHistoryFiles: notOnWebYet('Deepfake history'),
    deepfake: {
      frames: notOnWebYet('Reading video frames'),
      faces: notOnWebYet('Face detection'),
      scorer: notOnWebYet('The deepfake model'),
      tempFiles: notOnWebYet('Temporary files'),
      postFiles: notOnWebYet('Post media files'),
    },
  };
}
