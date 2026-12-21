/**
 * Deepfake check rules. The model gives every face a "fake score" from 0
 * (looks real) to 1 (looks manipulated); these rules turn a clip's scores into
 * a verdict. The result is a research signal, never proof about a person.
 */

export type DeepfakeVerdict = 'real' | 'uncertain' | 'fake';

export interface DeepfakeThresholds {
  /** Scores below this are "real". */
  low: number;
  /** Scores above this are "fake"; anything in between is "uncertain". */
  high: number;
}

/**
 * Thresholds of the on-device model (EfficientNet-B0 fine-tuned on GAN faces
 * and FF++). Calibrated on validation data so that at most 2% of fakes are
 * called real and at most 2% of real faces are called fake; see
 * models/results/thresholds.json.
 */
export const DEEPFAKE_THRESHOLDS: DeepfakeThresholds = {
  low: 0.09,
  high: 0.61,
};

/** Longer clips are refused (product rule shared with the server model). */
export const DEEPFAKE_MAX_VIDEO_SECONDS = 10;
/** Frames sampled evenly across a clip. */
export const DEEPFAKE_FRAME_COUNT = 16;
/** Fewer frames with a face than this and the clip is not scored. */
export const DEEPFAKE_MIN_FACE_FRAMES = 3;
/** Side of the square face crop the model reads. */
export const DEEPFAKE_INPUT_SIZE = 224;

export function verdictFromScore(
  score: number,
  thresholds: DeepfakeThresholds = DEEPFAKE_THRESHOLDS,
): DeepfakeVerdict {
  if (score < thresholds.low) return 'real';
  if (score > thresholds.high) return 'fake';
  return 'uncertain';
}

export type VideoLengthCheck =
  | { kind: 'ok'; durationSeconds: number }
  | { kind: 'tooLong'; durationSeconds: number }
  | { kind: 'unknown' };

export function checkVideoLength(
  durationSeconds: number | null | undefined,
  maxSeconds: number = DEEPFAKE_MAX_VIDEO_SECONDS,
): VideoLengthCheck {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return { kind: 'unknown' };
  }
  // A little slack: phones often report 10.02 s for a 10 s clip.
  if (durationSeconds > maxSeconds + 0.05) {
    return { kind: 'tooLong', durationSeconds };
  }
  return { kind: 'ok', durationSeconds };
}

/**
 * Evenly spaced timestamps (ms) from the first to near the last frame, the
 * same spread the Python evaluation used. Stops 100 ms before the end because
 * the very last timestamp often has no decodable frame.
 */
export function sampleTimesMs(
  durationSeconds: number,
  count: number = DEEPFAKE_FRAME_COUNT,
): number[] {
  const lastMs = Math.max(0, Math.floor(durationSeconds * 1000) - 100);
  if (count <= 1 || lastMs === 0) return [0];
  return Array.from({ length: count }, (_, i) =>
    Math.round((lastMs * i) / (count - 1)),
  );
}

export function meanScore(scores: readonly number[]): number {
  if (scores.length === 0) return Number.NaN;
  return scores.reduce((sum, s) => sum + s, 0) / scores.length;
}

/** Rectangle in image pixels. */
export interface PixelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The model was evaluated on square crops from another detector (OpenCV Haar,
 * models/infer.py). ML Kit's box is taller than wide, so using it directly
 * would stretch the face. These ratios, relative to the ML Kit box height,
 * give the matching square; measured on the same faces with both detectors.
 * The browser's detector has the same side but its own shift.
 */
const CROP_SIDE = 0.94;
const CROP_SHIFT_UP = 0.055;
/** Margin on every edge, as in infer.py. */
const CROP_MARGIN = 0.2;

/** Square around a detected face, clamped to the image. */
export function faceCropBox(
  face: PixelRect,
  imageWidth: number,
  imageHeight: number,
  shiftUp = CROP_SHIFT_UP,
): PixelRect {
  const half = CROP_SIDE * face.height * (0.5 + CROP_MARGIN);
  const centreX = face.left + face.width / 2;
  const centreY = face.top + face.height * (0.5 - shiftUp);
  const left = Math.max(0, Math.round(centreX - half));
  const top = Math.max(0, Math.round(centreY - half));
  const right = Math.min(imageWidth, Math.round(centreX + half));
  const bottom = Math.min(imageHeight, Math.round(centreY + half));
  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

export function largestFace<T extends { frame: PixelRect }>(
  faces: readonly T[],
): T | null {
  let best: T | null = null;
  for (const face of faces) {
    if (
      !best ||
      face.frame.width * face.frame.height >
        best.frame.width * best.frame.height
    ) {
      best = face;
    }
  }
  return best;
}
