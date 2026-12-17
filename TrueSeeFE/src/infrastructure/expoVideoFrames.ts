import { getThumbnailAsync } from 'expo-video-thumbnails';
import type { VideoFrameSource } from '../application/deepfakeDetection';

/**
 * Reads single frames of a local video as JPEG files. expo-video-thumbnails is
 * patched (patches/) to return the frame at `time` on Android; unpatched it
 * returns the nearest keyframe, so 16 samples can be the same 2 pictures.
 */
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
