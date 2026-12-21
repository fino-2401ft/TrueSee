import type { VideoFrame } from '../application/deepfakeDetection';
import type { BrowserFiles } from './webFiles';

export function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // The pixels are read back, so the canvas is not kept on the graphics card.
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is not available.');
  context.imageSmoothingQuality = 'high';
  return { canvas, context };
}

/** Saves a picture as a JPEG file of this page. */
export async function saveFrame(
  picture: CanvasImageSource,
  width: number,
  height: number,
  files: BrowserFiles,
): Promise<VideoFrame> {
  const { canvas, context } = createCanvas(width, height);
  context.drawImage(picture, 0, 0, width, height);
  const file = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 1),
  );
  if (!file) throw new Error('The picture could not be read.');
  return { uri: files.url(file), width, height };
}
