import type { DeepfakeDetectionDeps } from '../application/deepfakeDetection';
import type { KeptFiles } from '../application/deepfakeHistory';
import type { MediaPicker, MediaUploader } from '../application/mediaPorts';
import type { StoryFiles } from '../application/storyQueue';
import type { AuthApi } from './authApi';
import type { SessionStore } from './secureSessionStore';
import type { SqliteMessengerStore } from './sqliteMessengerStore';

/** Everything that differs between the phone app and the web app. */
export interface AppPlatform {
  authApi: AuthApi;
  sessionStore: SessionStore;
  /** How long the first screen waits for the stored session. */
  restoreTimeoutMs: number;
  /** Local messages, posts and the sync queue. */
  localStore: SqliteMessengerStore;
  mediaPicker: MediaPicker;
  mediaUploader: MediaUploader;
  storyFiles: StoryFiles;
  deepfakeHistoryFiles: KeptFiles;
  deepfake: Pick<
    DeepfakeDetectionDeps,
    'frames' | 'faces' | 'scorer' | 'tempFiles' | 'postFiles'
  >;
}
