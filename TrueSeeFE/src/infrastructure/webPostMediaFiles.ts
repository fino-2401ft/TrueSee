import type { PostMediaFiles } from '../application/deepfakeDetection';
import { saveFrame } from './webCanvas';
import type { BrowserFiles } from './webFiles';

/** Working copies of post media, held in this page. */
export function createWebPostMediaFiles(files: BrowserFiles): PostMediaFiles {
  return {
    async image(url) {
      const picture = await createImageBitmap(await files.read(url));
      try {
        return await saveFrame(picture, picture.width, picture.height, files);
      } finally {
        picture.close();
      }
    },
    async video(url) {
      return files.url(await files.read(url));
    },
  };
}
