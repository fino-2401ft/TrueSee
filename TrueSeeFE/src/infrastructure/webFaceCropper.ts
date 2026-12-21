import type { FaceCropper } from '../application/deepfakeDetection';
import {
  DEEPFAKE_INPUT_SIZE,
  faceCropBox,
  largestFace,
  type PixelRect,
} from '../domain/deepfake';
import type { OnnxModel } from './onnxModel';
import { createCanvas } from './webCanvas';
import type { BrowserFiles } from './webFiles';
import { YUNET_INPUT_SIZE, yunetFaces } from './yunetFaces';

/**
 * YuNet's box sits lower on the face than ML Kit's. Median offset to the
 * reference crop (OpenCV Haar, models/infer.py) over 278 frames of DFDC clips;
 * the size ratio is the same for both.
 */
const YUNET_CROP_SHIFT_UP = 0.026;

/** RGBA bytes to the model's planes: all blue, then green, then red. */
export function toBgrPlanes(rgba: ArrayLike<number>): Float32Array {
  const pixels = rgba.length / 4;
  const out = new Float32Array(pixels * 3);
  for (let i = 0; i < pixels; i += 1) {
    out[i] = rgba[i * 4 + 2]!;
    out[pixels + i] = rgba[i * 4 + 1]!;
    out[2 * pixels + i] = rgba[i * 4]!;
  }
  return out;
}

/** RGBA bytes to RGB floats 0..255, the deepfake model's input. */
export function toRgb(rgba: ArrayLike<number>): Float32Array {
  const pixels = rgba.length / 4;
  const out = new Float32Array(pixels * 3);
  for (let i = 0; i < pixels; i += 1) {
    out[i * 3] = rgba[i * 4]!;
    out[i * 3 + 1] = rgba[i * 4 + 1]!;
    out[i * 3 + 2] = rgba[i * 4 + 2]!;
  }
  return out;
}

/** Part of a picture, drawn into a square canvas and read back. */
function drawnPixels(
  picture: ImageBitmap,
  part: PixelRect,
  side: number,
  width = side,
  height = side,
): Uint8ClampedArray {
  const { context } = createCanvas(side, side);
  context.drawImage(
    picture,
    part.left,
    part.top,
    part.width,
    part.height,
    0,
    0,
    width,
    height,
  );
  return context.getImageData(0, 0, side, side).data;
}

/** ML Kit has no browser version, so YuNet finds the face here. */
export function createWebFaceCropper(
  model: OnnxModel,
  files: BrowserFiles,
): FaceCropper {
  return {
    async cropLargestFace({ uri, width, height }) {
      const picture = await createImageBitmap(await files.read(uri));
      try {
        const scale = YUNET_INPUT_SIZE / Math.max(width, height);
        const whole = { left: 0, top: 0, width, height };
        const pixels = drawnPixels(
          picture,
          whole,
          YUNET_INPUT_SIZE,
          width * scale,
          height * scale,
        );
        const output = await model.run('input', toBgrPlanes(pixels), [
          1,
          3,
          YUNET_INPUT_SIZE,
          YUNET_INPUT_SIZE,
        ]);
        const face = largestFace(
          yunetFaces(output).map((frame) => ({ frame })),
        );
        if (!face) return null;
        const { left, top, width: w, height: h } = face.frame;
        const box = faceCropBox(
          {
            left: left / scale,
            top: top / scale,
            width: w / scale,
            height: h / scale,
          },
          width,
          height,
          YUNET_CROP_SHIFT_UP,
        );
        return toRgb(drawnPixels(picture, box, DEEPFAKE_INPUT_SIZE));
      } finally {
        picture.close();
      }
    },
  };
}
