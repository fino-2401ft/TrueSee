import type { AppPlatform } from './platformTypes';
import { AUTH_TIMEOUT_MS } from './authApi';
import { notOnWebYet } from './notOnWebYet';
import { createIndexedDbStore } from './indexedDbStore';
import { createWebAuthApi } from './webAuthApi';
import { createWebDatabase } from './webDatabase';
import { browserFiles, createWebStoryFiles } from './webFiles';
import { createWebMediaPicker, createWebUploader } from './webMedia';
import { createWebTabs } from './webTabs';
import { createBrowserSessionStore } from './webSessionStore';

/** Runs once, before the first screen. */
export function preparePlatform(): void {
  // Scroll bars and form controls follow the system's dark mode too.
  document.documentElement.style.colorScheme = 'light dark';
}

/**
 * The browser. Parts still marked notOnWebYet are added step by step, see
 * specs/010-web-client/tasks.md.
 */
export function createPlatform(apiBaseUrl: string): AppPlatform {
  const authApi = createWebAuthApi(apiBaseUrl, window.localStorage);
  const database = createWebDatabase();
  return {
    authApi,
    sessionStore: createBrowserSessionStore(() => authApi.restore()),
    // The session comes from the server, not from this device.
    restoreTimeoutMs: AUTH_TIMEOUT_MS + 1_000,
    localStore: createIndexedDbStore(database, browserFiles),
    tabs: createWebTabs(),
    mediaPicker: createWebMediaPicker(browserFiles),
    mediaUploader: createWebUploader(browserFiles),
    storyFiles: createWebStoryFiles(database, browserFiles),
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
