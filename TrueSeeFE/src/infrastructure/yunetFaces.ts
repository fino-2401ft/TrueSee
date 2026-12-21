import type { PixelRect } from '../domain/deepfake';

/** Side of the square picture that assets/models/face_yunet.onnx reads. */
export const YUNET_INPUT_SIZE = 640;
const STRIDES = [8, 16, 32];
const MIN_CONFIDENCE = 0.6;
const MAX_OVERLAP = 0.3;

function overlap(a: PixelRect, b: PixelRect): number {
  const w =
    Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h =
    Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.width * a.height + b.width * b.height - w * h);
}

/**
 * Faces in the model's output, in input pixels. Every cell of three grids
 * proposes one box; of boxes on the same face the most certain one stays.
 */
export function yunetFaces(output: Record<string, Float32Array>): PixelRect[] {
  const found: { confidence: number; frame: PixelRect }[] = [];
  for (const stride of STRIDES) {
    const classes = output[`cls_${stride}`];
    const objects = output[`obj_${stride}`];
    const boxes = output[`bbox_${stride}`];
    if (!classes || !objects || !boxes) {
      throw new Error('The face model returned no boxes.');
    }
    const columns = YUNET_INPUT_SIZE / stride;
    classes.forEach((value, i) => {
      const confidence = Math.sqrt(value * objects[i]!);
      if (!(confidence >= MIN_CONFIDENCE)) return;
      const [dx, dy, logWidth, logHeight] = boxes.subarray(i * 4, i * 4 + 4);
      const width = Math.exp(logWidth!) * stride;
      const height = Math.exp(logHeight!) * stride;
      const left = ((i % columns) + dx!) * stride - width / 2;
      const top = (Math.floor(i / columns) + dy!) * stride - height / 2;
      found.push({ confidence, frame: { left, top, width, height } });
    });
  }
  found.sort((a, b) => b.confidence - a.confidence);
  const kept: PixelRect[] = [];
  for (const { frame } of found) {
    if (kept.every((other) => overlap(frame, other) < MAX_OVERLAP)) {
      kept.push(frame);
    }
  }
  return kept;
}
