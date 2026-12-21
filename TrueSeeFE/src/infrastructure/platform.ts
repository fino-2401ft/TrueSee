import { registerGlobals } from '@livekit/react-native';
import { singleTab } from '../application/tabs';
import type { AppPlatform } from './platformTypes';
import { createAuthApi } from './authApi';
import { createCloudinaryUploader } from './cloudinaryUpload';
import { createExpoKeptFiles } from './expoKeptFiles';
import { createExpoMediaPicker } from './expoMediaPicker';
import { createExpoPostMediaFiles } from './expoPostMediaFiles';
import { createExpoStoryFiles } from './expoStoryFiles';
import { createExpoTempFiles } from './expoTempFiles';
import { createExpoVideoFrames } from './expoVideoFrames';
import { createMlKitFaceCropper } from './mlKitFaceCropper';
import MODEL_ASSET from '../../assets/models/truesee_b0.onnx';
import { createNativeOnnxModel } from './nativeOnnxModel';
import { createOnnxFakeScorer } from './onnxFakeScorer';
import { createSecureSessionStore } from './secureSessionStore';
import { createSqliteMessengerStore } from './sqliteMessengerStore';

/** Runs once, before the first screen. */
export function preparePlatform(): void {
  registerGlobals();
}

/** Android and iOS. The browser version is platform.web.ts. */
export function createPlatform(apiBaseUrl: string): AppPlatform {
  const tempFiles = createExpoTempFiles();
  return {
    authApi: createAuthApi(apiBaseUrl),
    sessionStore: createSecureSessionStore(),
    restoreTimeoutMs: 3_000,
    localStore: createSqliteMessengerStore(),
    tabs: singleTab,
    mediaPicker: createExpoMediaPicker(),
    mediaUploader: createCloudinaryUploader(),
    storyFiles: createExpoStoryFiles(),
    deepfakeHistoryFiles: createExpoKeptFiles('deepfake-history'),
    deepfake: {
      frames: createExpoVideoFrames(),
      faces: createMlKitFaceCropper(tempFiles),
      scorer: createOnnxFakeScorer(createNativeOnnxModel(MODEL_ASSET)),
      tempFiles,
      postFiles: createExpoPostMediaFiles(),
    },
  };
}
