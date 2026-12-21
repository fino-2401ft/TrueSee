import type { AppPlatform } from './platformTypes';
import { createMemorySessionStore } from './memorySessionStore';
import { notOnWebYet } from './notOnWebYet';

/** Runs once, before the first screen. The browser needs no setup. */
export function preparePlatform(): void {}

/**
 * The browser. Parts still marked notOnWebYet are added step by step, see
 * specs/010-web-client/tasks.md.
 */
export function createPlatform(): AppPlatform {
  return {
    // Tokens must not reach localStorage, where any script can read them.
    sessionStore: createMemorySessionStore(),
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
