import { getThumbnailAsync } from 'expo-video-thumbnails';
import type { VideoFrameSource } from '../application/deepfakeDetection';

/** Reads single frames of a local video as JPEG files (expo-video-thumbnails). */
export function createExpoVideoFrames(): VideoFrameSource {
  return {
    async frameAt(videoUri, timeMs) {
      const thumb = await getThumbnailAsync(videoUri, {
        time: timeMs,
        quality: 1,
      });
      return { uri: thumb.uri, width: thumb.width, height: thumb.height };
    },
  };
}
