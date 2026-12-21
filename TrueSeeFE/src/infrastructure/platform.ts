import { registerGlobals } from '@livekit/react-native';
import type { AppPlatform } from './platformTypes';
import { createCloudinaryUploader } from './cloudinaryUpload';
import { createExpoKeptFiles } from './expoKeptFiles';
import { createExpoMediaPicker } from './expoMediaPicker';
import { createExpoPostMediaFiles } from './expoPostMediaFiles';
import { createExpoStoryFiles } from './expoStoryFiles';
import { createExpoTempFiles } from './expoTempFiles';
import { createExpoVideoFrames } from './expoVideoFrames';
import { createMlKitFaceCropper } from './mlKitFaceCropper';
import { createOnnxFakeScorer } from './onnxFakeScorer';
import { createSecureSessionStore } from './secureSessionStore';
import { createSqliteMessengerStore } from './sqliteMessengerStore';

/** Runs once, before the first screen. */
export function preparePlatform(): void {
  registerGlobals();
}

/** Android and iOS. The browser version is platform.web.ts. */
export function createPlatform(): AppPlatform {
  const tempFiles = createExpoTempFiles();
  return {
    sessionStore: createSecureSessionStore(),
    localStore: createSqliteMessengerStore(),
    mediaPicker: createExpoMediaPicker(),
    mediaUploader: createCloudinaryUploader(),
    storyFiles: createExpoStoryFiles(),
    deepfakeHistoryFiles: createExpoKeptFiles('deepfake-history'),
    deepfake: {
      frames: createExpoVideoFrames(),
      faces: createMlKitFaceCropper(tempFiles),
      scorer: createOnnxFakeScorer(),
      tempFiles,
      postFiles: createExpoPostMediaFiles(),
    },
  };
}
