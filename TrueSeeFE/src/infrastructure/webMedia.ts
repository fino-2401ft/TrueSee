import type { MediaPicker, MediaUploader } from '../application/mediaPorts';
import { uploadImageToCloudinary } from './cloudinaryUpload';
import { createExpoMediaPicker } from './expoMediaPicker';
import type { BrowserFiles } from './webFiles';

/** Large enough for any screen, and well under the media host's limit. */
export const WEB_IMAGE_MAX_SIDE = 2048;

/** Part of the source to draw, and the size to draw it at. */
export function fitImage(
  width: number,
  height: number,
  square: boolean,
): { x: number; y: number; w: number; h: number; outW: number; outH: number } {
  const side = Math.min(width, height);
  const w = square ? side : width;
  const h = square ? side : height;
  const scale = Math.min(1, WEB_IMAGE_MAX_SIDE / Math.max(w, h));
  return {
    x: Math.round((width - w) / 2),
    y: Math.round((height - h) / 2),
    w,
    h,
    outW: Math.max(1, Math.round(w * scale)),
    outH: Math.max(1, Math.round(h * scale)),
  };
}

/** Browsers do not crop or compress a picked photo, unlike the phones. */
async function toJpeg(
  file: Blob,
  quality: number,
  square: boolean,
): Promise<{ blob: Blob; base64: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const { x, y, w, h, outW, outH } = fitImage(
    bitmap.width,
    bitmap.height,
    square,
  );
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available.');
  // JPEG has no transparency; without this it would turn black.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, outW, outH);
  context.drawImage(bitmap, x, y, w, h, 0, 0, outW, outH);
  bitmap.close();
  const dataUri = canvas.toDataURL('image/jpeg', quality);
  return {
    blob: await (await fetch(dataUri)).blob(),
    base64: dataUri.slice(dataUri.indexOf(',') + 1),
    width: outW,
    height: outH,
  };
}

export function createWebMediaPicker(files: BrowserFiles): MediaPicker {
  const picker = createExpoMediaPicker();
  return {
    async pickImage(options) {
      const picked = await picker.pickImage(options);
      if (picked.kind !== 'picked') return picked;
      const { media } = picked;
      // Drawing it would stop the animation.
      if (media.mimeType === 'image/gif' && !options.square) return picked;
      try {
        const { blob, ...jpeg } = await toJpeg(
          await files.read(media.uri),
          options.quality,
          Boolean(options.square),
        );
        files.release(media.uri);
        return {
          kind: 'picked',
          media: {
            ...media,
            ...jpeg,
            uri: files.url(blob),
            mimeType: 'image/jpeg',
            fileName: undefined,
            fileSize: blob.size,
          },
        };
      } catch {
        // Not a picture this browser can read, such as HEIC in Chrome.
        return { kind: 'picked', media: { ...media, base64: undefined } };
      }
    },
    async pickVideo(options) {
      const picked = await picker.pickVideo(options);
      if (picked.kind !== 'picked') return picked;
      const { durationSeconds } = picked.media;
      // The browser reports 0 for a file it cannot play.
      return {
        kind: 'picked',
        media: { ...picked.media, durationSeconds: durationSeconds || null },
      };
    },
  };
}

export function createWebUploader(files: BrowserFiles): MediaUploader {
  return {
    async upload(signature, media) {
      if (media.kind === 'dataUri') {
        return uploadImageToCloudinary(signature, media.dataUri);
      }
      return uploadImageToCloudinary(signature, await files.read(media.uri));
    },
  };
}
