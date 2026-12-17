import {
  createDeepfakeDetection,
  type DeepfakeProgress,
  type FaceCropper,
  type FakeScorer,
  type VideoFrameSource,
} from '../../src/application/deepfakeDetection';
import type {
  MediaPicker,
  PickedMedia,
} from '../../src/application/mediaPorts';

const pickVideo = jest.fn<
  ReturnType<MediaPicker['pickVideo']>,
  Parameters<MediaPicker['pickVideo']>
>(() =>
  Promise.resolve({
    kind: 'picked' as const,
    media: { uri: 'file:///clip.mp4', durationSeconds: 8 },
  }),
);
const picker: MediaPicker = { pickImage: jest.fn(), pickVideo };

function setup(options: {
  facesAt?: (timeMs: number) => boolean;
  scores?: (count: number) => number[];
  frameError?: Error;
}) {
  const frameCalls: number[] = [];
  const frameAt = jest.fn<
    ReturnType<VideoFrameSource['frameAt']>,
    Parameters<VideoFrameSource['frameAt']>
  >((_uri, timeMs) => {
    if (options.frameError) return Promise.reject(options.frameError);
    frameCalls.push(timeMs);
    return Promise.resolve({
      uri: `file:///frame-${timeMs}.jpg`,
      width: 640,
      height: 480,
    });
  });
  const frames: VideoFrameSource = { frameAt };
  const faces: FaceCropper = {
    cropLargestFace: jest.fn((frame) => {
      const time = Number(/frame-(\d+)/.exec(frame.uri)?.[1]);
      const hasFace = options.facesAt ? options.facesAt(time) : true;
      return Promise.resolve(hasFace ? new Float32Array(3) : null);
    }),
  };
  const score = jest.fn<
    ReturnType<FakeScorer['score']>,
    Parameters<FakeScorer['score']>
  >((crops) =>
    Promise.resolve(
      options.scores ? options.scores(crops.length) : crops.map(() => 0.9),
    ),
  );
  const scorer: FakeScorer = { score };
  const discarded: string[] = [];
  let clock = 1000;
  const detection = createDeepfakeDetection({
    picker,
    frames,
    faces,
    scorer,
    tempFiles: { discard: (uri) => discarded.push(uri) },
    now: () => (clock += 250),
  });
  return { detection, frameAt, score, frameCalls, discarded };
}

const clip = (durationSeconds: number | null): PickedMedia => ({
  uri: 'file:///clip.mp4',
  durationSeconds,
});

describe('deepfake detection', () => {
  it('asks the picker for a video of at most 10 s', async () => {
    const { detection } = setup({});
    await detection.pickVideo();
    expect(pickVideo).toHaveBeenCalledWith({ maxDurationSeconds: 10 });
  });

  it('scores 16 frames and calls a high mean score fake', async () => {
    const { detection, score, frameCalls } = setup({});
    const outcome = await detection.analyzeVideo(clip(8));
    expect(frameCalls).toHaveLength(16);
    expect(score).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({
      kind: 'result',
      result: {
        verdict: 'fake',
        framesSampled: 16,
        facesFound: 16,
        durationSeconds: 8,
        previewUri: 'file:///frame-0.jpg',
      },
    });
    if (outcome.kind === 'result') {
      expect(outcome.result.score).toBeCloseTo(0.9);
      expect(outcome.result.elapsedMs).toBeGreaterThan(0);
    }
  });

  it('averages only the frames with a face', async () => {
    const { detection, score } = setup({
      facesAt: (t) => t < 4000,
      scores: (n) => Array.from({ length: n }, () => 0.02),
    });
    const outcome = await detection.analyzeVideo(clip(8));
    const crops = score.mock.calls[0]?.[0] ?? [];
    expect(crops.length).toBeLessThan(16);
    expect(outcome).toMatchObject({
      kind: 'result',
      result: { verdict: 'real', facesFound: crops.length },
    });
  });

  it('calls a middle score uncertain', async () => {
    const { detection } = setup({
      scores: (n) => Array.from({ length: n }, () => 0.4),
    });
    const outcome = await detection.analyzeVideo(clip(5));
    expect(outcome).toMatchObject({
      kind: 'result',
      result: { verdict: 'uncertain' },
    });
  });

  it('does not score a clip with fewer than 3 face frames', async () => {
    const { detection, score } = setup({ facesAt: (t) => t === 0 });
    const outcome = await detection.analyzeVideo(clip(8));
    expect(outcome).toEqual({
      kind: 'noFace',
      framesSampled: 16,
      facesFound: 1,
    });
    expect(score).not.toHaveBeenCalled();
  });

  it('refuses clips longer than 10 s before reading any frame', async () => {
    const { detection, frameAt } = setup({});
    const outcome = await detection.analyzeVideo(clip(14));
    expect(outcome).toEqual({
      kind: 'tooLong',
      durationSeconds: 14,
      maxSeconds: 10,
    });
    expect(frameAt).not.toHaveBeenCalled();
  });

  it('refuses clips of unknown length', async () => {
    const { detection } = setup({});
    expect(await detection.analyzeVideo(clip(null))).toEqual({
      kind: 'unknownLength',
    });
  });

  it('turns a failure into an error outcome', async () => {
    const { detection } = setup({ frameError: new Error('decoder crashed') });
    expect(await detection.analyzeVideo(clip(6))).toEqual({
      kind: 'error',
      message: 'decoder crashed',
    });
  });

  it('deletes its working files but keeps the preview until the next check', async () => {
    const { detection, discarded } = setup({});
    await detection.analyzeVideo(clip(8));
    expect(discarded).toHaveLength(16); // 15 frames and the copied video
    expect(discarded).toContain('file:///clip.mp4');
    expect(discarded).not.toContain('file:///frame-0.jpg');

    await detection.analyzeVideo(clip(14)); // refused, but a new check
    expect(discarded).toContain('file:///frame-0.jpg');
  });

  it('deletes the copied video when a check fails', async () => {
    const { detection, discarded } = setup({ frameError: new Error('x') });
    await detection.analyzeVideo(clip(6));
    expect(discarded).toEqual(['file:///clip.mp4']);
  });

  it('reports progress through frames and scoring', async () => {
    const { detection } = setup({});
    const seen: DeepfakeProgress[] = [];
    await detection.analyzeVideo(clip(6), (p) => seen.push(p));
    expect(seen[0]).toEqual({ stage: 'frames', done: 0, total: 16 });
    expect(seen).toContainEqual({ stage: 'frames', done: 16, total: 16 });
    expect(seen.at(-1)).toEqual({ stage: 'scoring', done: 16, total: 16 });
  });
});
