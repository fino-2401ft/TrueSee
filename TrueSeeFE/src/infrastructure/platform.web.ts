import FACE_MODEL_ASSET from '../../assets/models/face_yunet.onnx';
import MODEL_ASSET from '../../assets/models/truesee_b0.onnx';
import type { AppPlatform } from './platformTypes';
import { AUTH_TIMEOUT_MS } from './authApi';
import { createIndexedDbStore } from './indexedDbStore';
import { createOnnxFakeScorer } from './onnxFakeScorer';
import { createWebAuthApi } from './webAuthApi';
import { createWebDatabase } from './webDatabase';
import { browserFiles, createWebKeptFiles } from './webFiles';
import { createWebFaceCropper } from './webFaceCropper';
import { createWebMediaPicker, createWebUploader } from './webMedia';
import { createWebOnnxModel } from './webOnnxModel';
import { createWebPostMediaFiles } from './webPostMediaFiles';
import { createWebTabs } from './webTabs';
import { createBrowserSessionStore } from './webSessionStore';
import { createWebVideoFrames } from './webVideoFrames';

/** Runs once, before the first screen. */
export function preparePlatform(): void {
  // Scroll bars and form controls follow the system's dark mode too.
  document.documentElement.style.colorScheme = 'light dark';
}

/** The browser. The phone version is platform.ts. */
export function createPlatform(apiBaseUrl: string): AppPlatform {
  const authApi = createWebAuthApi(apiBaseUrl, window.localStorage);
  const database = createWebDatabase();
  const keptFiles = createWebKeptFiles(database, browserFiles);
  const frames = createWebVideoFrames(browserFiles);
  return {
    authApi,
    sessionStore: createBrowserSessionStore(() => authApi.restore()),
    // The session comes from the server, not from this device.
    restoreTimeoutMs: AUTH_TIMEOUT_MS + 1_000,
    localStore: createIndexedDbStore(database, browserFiles),
    tabs: createWebTabs(),
    mediaPicker: createWebMediaPicker(browserFiles),
    mediaUploader: createWebUploader(browserFiles),
    storyFiles: keptFiles,
    deepfakeHistoryFiles: keptFiles,
    deepfake: {
      frames,
      faces: createWebFaceCropper(
        createWebOnnxModel(FACE_MODEL_ASSET),
        browserFiles,
      ),
      // One face at a time, so the page stays responsive.
      scorer: createOnnxFakeScorer(createWebOnnxModel(MODEL_ASSET), 1),
      tempFiles: {
        discard(uri) {
          frames.close(uri);
          browserFiles.release(uri);
        },
      },
      postFiles: createWebPostMediaFiles(browserFiles),
    },
  };
}
