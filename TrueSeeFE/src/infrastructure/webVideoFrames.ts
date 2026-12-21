import type { VideoFrameSource } from '../application/deepfakeDetection';
import { saveFrame } from './webCanvas';
import type { BrowserFiles } from './webFiles';

const TIMEOUT_MS = 15_000;

/** Resolves on `event`, which must come from the action that `start` begins. */
function waitFor(
  video: HTMLVideoElement,
  event: 'loadeddata' | 'seeked',
  start: () => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (settle: () => void) => () => {
      clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener('error', failed);
      settle();
    };
    const done = finish(resolve);
    const failed = finish(() =>
      reject(new Error('This browser could not read the video.')),
    );
    const timer = setTimeout(failed, TIMEOUT_MS);
    video.addEventListener(event, done);
    video.addEventListener('error', failed);
    start();
  });
}

export interface WebVideoFrames extends VideoFrameSource {
  /** Lets go of the video if it is the one being read. */
  close(videoUri: string): void;
}

/** Reads frames by seeking in a video element that is never shown. */
export function createWebVideoFrames(files: BrowserFiles): WebVideoFrames {
  let current: { uri: string; video: HTMLVideoElement } | null = null;

  function close(videoUri: string): void {
    if (current?.uri !== videoUri) return;
    current.video.removeAttribute('src');
    current.video.load();
    current = null;
  }

  async function open(uri: string): Promise<HTMLVideoElement> {
    if (current?.uri === uri) return current.video;
    if (current) close(current.uri);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    await waitFor(video, 'loadeddata', () => {
      video.src = uri;
      video.load();
    });
    current = { uri, video };
    return video;
  }

  return {
    async frameAt(videoUri, timeMs) {
      const video = await open(videoUri);
      await waitFor(video, 'seeked', () => {
        video.currentTime = timeMs / 1000;
      });
      return saveFrame(video, video.videoWidth, video.videoHeight, files);
    },
    close,
  };
}
