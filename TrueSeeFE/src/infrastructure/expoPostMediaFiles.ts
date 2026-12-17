import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { PostMediaFiles } from '../application/deepfakeDetection';

/** Working copies of post media in the cache folder. */
export function createExpoPostMediaFiles(): PostMediaFiles {
  let count = 0;
  return {
    // Saving the picture again also turns it upright (EXIF), so the face box
    // and the crop use the same coordinates. Reads http, file and data URIs.
    async image(url) {
      const context = ImageManipulator.manipulate(url);
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: 1,
      });
      context.release();
      rendered.release();
      return { uri: saved.uri, width: saved.width, height: saved.height };
    },
    async video(url) {
      count += 1;
      const name = `post-check-${Date.now()}-${count}.mp4`;
      const copy = new File(Paths.cache, name);
      if (/^https?:/i.test(url)) {
        await File.downloadFileAsync(url, copy);
      } else {
        await new File(url).copy(copy);
      }
      return copy.uri;
    },
  };
}
