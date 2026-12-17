import {
  checkVideoLength,
  DEEPFAKE_MAX_VIDEO_SECONDS,
  DEEPFAKE_MIN_FACE_FRAMES,
  DEEPFAKE_THRESHOLDS,
  meanScore,
  sampleTimesMs,
  verdictFromScore,
  type DeepfakeThresholds,
  type DeepfakeVerdict,
} from '../domain/deepfake';
import type { MediaPicker, MediaPickResult, PickedMedia } from './mediaPorts';

/** A still frame taken from a video, saved as an image file. */
export interface VideoFrame {
  uri: string;
  width: number;
  height: number;
}

export interface VideoFrameSource {
  frameAt(videoUri: string, timeMs: number): Promise<VideoFrame>;
}

/** RGB pixels of the largest face, resized to the model's input square. */
export interface FaceCropper {
  cropLargestFace(frame: VideoFrame): Promise<Float32Array | null>;
}

/** Removes working copies (frames, crops, the picker's copy of the video). */
export interface TempFiles {
  /** Never throws, and ignores files that are not the app's own copies. */
  discard(uri: string): void;
}

/** On-device model: one fake score (0..1) per face crop. */
export interface FakeScorer {
  score(faces: readonly Float32Array[]): Promise<number[]>;
}

export interface DeepfakeResult {
  verdict: DeepfakeVerdict;
  /** Mean fake score of the frames that showed a face. */
  score: number;
  frameScores: number[];
  framesSampled: number;
  facesFound: number;
  durationSeconds: number;
  elapsedMs: number;
  thresholds: DeepfakeThresholds;
  /** First sampled frame, for a preview. */
  previewUri: string | null;
}

export type DeepfakeOutcome =
  | { kind: 'result'; result: DeepfakeResult }
  | { kind: 'tooLong'; durationSeconds: number; maxSeconds: number }
  | { kind: 'unknownLength' }
  | { kind: 'noFace'; framesSampled: number; facesFound: number }
  | { kind: 'error'; message: string };

export type DeepfakeStage = 'frames' | 'scoring';

export interface DeepfakeProgress {
  stage: DeepfakeStage;
  done: number;
  total: number;
}

export interface DeepfakeDetectionDeps {
  picker: MediaPicker;
  frames: VideoFrameSource;
  faces: FaceCropper;
  scorer: FakeScorer;
  tempFiles: TempFiles;
  thresholds?: DeepfakeThresholds;
  now?: () => number;
}

function messageOf(err: unknown): string {
  return err instanceof Error && err.message
    ? err.message
    : 'The video could not be checked.';
}

export function createDeepfakeDetection(deps: DeepfakeDetectionDeps) {
  const thresholds = deps.thresholds ?? DEEPFAKE_THRESHOLDS;
  const now = deps.now ?? (() => Date.now());
  // The last result still shows its preview, so it is kept until the next check.
  let lastPreviewUri: string | null = null;

  function pickVideo(): Promise<MediaPickResult> {
    return deps.picker.pickVideo({
      maxDurationSeconds: DEEPFAKE_MAX_VIDEO_SECONDS,
    });
  }

  async function analyzeVideo(
    media: PickedMedia,
    onProgress?: (progress: DeepfakeProgress) => void,
  ): Promise<DeepfakeOutcome> {
    try {
      return await analyze(media, onProgress);
    } finally {
      deps.tempFiles.discard(media.uri);
    }
  }

  async function analyze(
    media: PickedMedia,
    onProgress?: (progress: DeepfakeProgress) => void,
  ): Promise<DeepfakeOutcome> {
    if (lastPreviewUri) deps.tempFiles.discard(lastPreviewUri);
    lastPreviewUri = null;
    const length = checkVideoLength(media.durationSeconds);
    if (length.kind === 'unknown') return { kind: 'unknownLength' };
    if (length.kind === 'tooLong') {
      return {
        kind: 'tooLong',
        durationSeconds: length.durationSeconds,
        maxSeconds: DEEPFAKE_MAX_VIDEO_SECONDS,
      };
    }

    const started = now();
    try {
      const times = sampleTimesMs(length.durationSeconds);
      const crops: Float32Array[] = [];
      for (const [index, timeMs] of times.entries()) {
        onProgress?.({ stage: 'frames', done: index, total: times.length });
        const frame = await deps.frames.frameAt(media.uri, timeMs);
        lastPreviewUri ??= frame.uri;
        try {
          const crop = await deps.faces.cropLargestFace(frame);
          if (crop) crops.push(crop);
        } finally {
          if (frame.uri !== lastPreviewUri) deps.tempFiles.discard(frame.uri);
        }
      }
      onProgress?.({
        stage: 'frames',
        done: times.length,
        total: times.length,
      });

      if (crops.length < DEEPFAKE_MIN_FACE_FRAMES) {
        return {
          kind: 'noFace',
          framesSampled: times.length,
          facesFound: crops.length,
        };
      }

      onProgress?.({ stage: 'scoring', done: 0, total: crops.length });
      const frameScores = await deps.scorer.score(crops);
      onProgress?.({
        stage: 'scoring',
        done: crops.length,
        total: crops.length,
      });
      const score = meanScore(frameScores);
      if (!Number.isFinite(score)) {
        return { kind: 'error', message: 'The model returned no score.' };
      }
      return {
        kind: 'result',
        result: {
          verdict: verdictFromScore(score, thresholds),
          score,
          frameScores,
          framesSampled: times.length,
          facesFound: crops.length,
          durationSeconds: length.durationSeconds,
          elapsedMs: now() - started,
          thresholds,
          previewUri: lastPreviewUri,
        },
      };
    } catch (err) {
      return { kind: 'error', message: messageOf(err) };
    }
  }

  return { pickVideo, analyzeVideo };
}
