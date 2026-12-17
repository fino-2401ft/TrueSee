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
import type { PostMedia } from '../domain/post';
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

/**
 * Working copies of a post's media, which can be remote or still on this
 * phone. The caller discards them; the original is never handed out.
 */
export interface PostMediaFiles {
  image(url: string): Promise<VideoFrame>;
  video(url: string): Promise<string>;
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

/** A post's media can also fail to load, e.g. without a connection. */
export type PostMediaOutcome = DeepfakeOutcome | { kind: 'loadFailed' };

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
  postFiles: PostMediaFiles;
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
  // Frames and the model are heavy, so checks run one after another.
  let queue: Promise<unknown> = Promise.resolve();

  function inTurn<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function pickVideo(): Promise<MediaPickResult> {
    return deps.picker.pickVideo({
      maxDurationSeconds: DEEPFAKE_MAX_VIDEO_SECONDS,
    });
  }

  function analyzeVideo(
    media: PickedMedia,
    onProgress?: (progress: DeepfakeProgress) => void,
  ): Promise<DeepfakeOutcome> {
    return inTurn(async () => {
      if (lastPreviewUri) deps.tempFiles.discard(lastPreviewUri);
      lastPreviewUri = null;
      try {
        const outcome = await checkClip(
          media.uri,
          media.durationSeconds,
          onProgress,
        );
        if (outcome.kind === 'result') {
          lastPreviewUri = outcome.result.previewUri;
        }
        return outcome;
      } finally {
        deps.tempFiles.discard(media.uri);
      }
    });
  }

  /** Checks the photo or video of a post; its file is loaded first. */
  function analyzePostMedia(
    media: Pick<PostMedia, 'mediaType' | 'url' | 'durationSeconds'>,
  ): Promise<PostMediaOutcome> {
    return inTurn(() =>
      media.mediaType === 'VIDEO'
        ? analyzePostVideo(media.url, media.durationSeconds)
        : analyzePostImage(media.url),
    );
  }

  async function analyzePostVideo(
    url: string,
    durationSeconds: number | null | undefined,
  ): Promise<PostMediaOutcome> {
    // Refused clips are not downloaded.
    const refused = refusedLength(durationSeconds);
    if (refused) return refused;
    let uri: string;
    try {
      uri = await deps.postFiles.video(url);
    } catch {
      return { kind: 'loadFailed' };
    }
    try {
      const outcome = await checkClip(uri, durationSeconds);
      if (outcome.kind !== 'result') return outcome;
      const { previewUri } = outcome.result;
      if (previewUri) deps.tempFiles.discard(previewUri);
      return {
        kind: 'result',
        result: { ...outcome.result, previewUri: null },
      };
    } finally {
      deps.tempFiles.discard(uri);
    }
  }

  async function analyzePostImage(url: string): Promise<PostMediaOutcome> {
    const started = now();
    let image: VideoFrame;
    try {
      image = await deps.postFiles.image(url);
    } catch {
      return { kind: 'loadFailed' };
    }
    try {
      const crop = await deps.faces.cropLargestFace(image);
      if (!crop) return { kind: 'noFace', framesSampled: 1, facesFound: 0 };
      return await scoreFaces([crop], {
        framesSampled: 1,
        durationSeconds: 0,
        started,
        previewUri: null,
      });
    } catch (err) {
      return { kind: 'error', message: messageOf(err) };
    } finally {
      deps.tempFiles.discard(image.uri);
    }
  }

  /** Samples and scores a clip. Only a result keeps its preview file. */
  async function checkClip(
    uri: string,
    duration: number | null | undefined,
    onProgress?: (progress: DeepfakeProgress) => void,
  ): Promise<DeepfakeOutcome> {
    const refused = refusedLength(duration);
    if (refused) return refused;
    const durationSeconds = duration ?? 0;

    const started = now();
    let previewUri: string | null = null;
    let outcome: DeepfakeOutcome;
    try {
      const times = sampleTimesMs(durationSeconds);
      const crops: Float32Array[] = [];
      for (const [index, timeMs] of times.entries()) {
        onProgress?.({ stage: 'frames', done: index, total: times.length });
        const frame = await deps.frames.frameAt(uri, timeMs);
        previewUri ??= frame.uri;
        try {
          const crop = await deps.faces.cropLargestFace(frame);
          if (crop) crops.push(crop);
        } finally {
          if (frame.uri !== previewUri) deps.tempFiles.discard(frame.uri);
        }
      }
      onProgress?.({
        stage: 'frames',
        done: times.length,
        total: times.length,
      });

      if (crops.length < DEEPFAKE_MIN_FACE_FRAMES) {
        outcome = {
          kind: 'noFace',
          framesSampled: times.length,
          facesFound: crops.length,
        };
      } else {
        onProgress?.({ stage: 'scoring', done: 0, total: crops.length });
        outcome = await scoreFaces(crops, {
          framesSampled: times.length,
          durationSeconds,
          started,
          previewUri,
        });
        onProgress?.({
          stage: 'scoring',
          done: crops.length,
          total: crops.length,
        });
      }
    } catch (err) {
      outcome = { kind: 'error', message: messageOf(err) };
    }
    if (outcome.kind !== 'result' && previewUri) {
      deps.tempFiles.discard(previewUri);
    }
    return outcome;
  }

  async function scoreFaces(
    crops: readonly Float32Array[],
    context: {
      framesSampled: number;
      durationSeconds: number;
      started: number;
      previewUri: string | null;
    },
  ): Promise<DeepfakeOutcome> {
    const frameScores = await deps.scorer.score(crops);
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
        framesSampled: context.framesSampled,
        facesFound: crops.length,
        durationSeconds: context.durationSeconds,
        elapsedMs: now() - context.started,
        thresholds,
        previewUri: context.previewUri,
      },
    };
  }

  return { pickVideo, analyzeVideo, analyzePostMedia };
}

function refusedLength(
  durationSeconds: number | null | undefined,
): Extract<DeepfakeOutcome, { kind: 'tooLong' | 'unknownLength' }> | null {
  const length = checkVideoLength(durationSeconds);
  if (length.kind === 'unknown') return { kind: 'unknownLength' };
  if (length.kind === 'tooLong') {
    return {
      kind: 'tooLong',
      durationSeconds: length.durationSeconds,
      maxSeconds: DEEPFAKE_MAX_VIDEO_SECONDS,
    };
  }
  return null;
}
