import {
  createDeepfakeDetection,
  type DeepfakeProgress,
  type FaceCropper,
  type FakeScorer,
  type PostMediaFiles,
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
  loadError?: Error;
  imageHasFace?: boolean;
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
      if (frame.uri === 'file:///post.jpg') {
        return Promise.resolve(
          options.imageHasFace === false ? null : new Float32Array(3),
        );
      }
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
  const load = <T>(value: T) =>
    options.loadError
      ? Promise.reject(options.loadError)
      : Promise.resolve(value);
  const postFiles = {
    image: jest.fn<
      ReturnType<PostMediaFiles['image']>,
      Parameters<PostMediaFiles['image']>
    >(() => load({ uri: 'file:///post.jpg', width: 640, height: 480 })),
    video: jest.fn<
      ReturnType<PostMediaFiles['video']>,
      Parameters<PostMediaFiles['video']>
    >(() => load('file:///post.mp4')),
  };
  const discarded: string[] = [];
  let clock = 1000;
  const detection = createDeepfakeDetection({
    picker,
    frames,
    faces,
    scorer,
    tempFiles: { discard: (uri) => discarded.push(uri) },
    postFiles,
    now: () => (clock += 250),
  });
  return { detection, frameAt, score, frameCalls, discarded, postFiles };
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

describe('deepfake check of a post', () => {
  const image = {
    mediaType: 'IMAGE' as const,
    url: 'https://example.com/a.jpg',
  };
  const video = {
    mediaType: 'VIDEO' as const,
    url: 'https://example.com/a.mp4',
    durationSeconds: 6,
  };

  it('scores the one face of a photo and deletes the working copy', async () => {
    const { detection, frameAt, score, discarded } = setup({
      scores: () => [0.05],
    });
    const outcome = await detection.analyzePostMedia(image);
    expect(outcome).toMatchObject({
      kind: 'result',
      result: { verdict: 'real', score: 0.05, framesSampled: 1 },
    });
    expect(score).toHaveBeenCalledTimes(1);
    expect(frameAt).not.toHaveBeenCalled();
    expect(discarded).toEqual(['file:///post.jpg']);
  });

  it('reports a photo without a face', async () => {
    const { detection, score } = setup({ imageHasFace: false });
    expect(await detection.analyzePostMedia(image)).toMatchObject({
      kind: 'noFace',
    });
    expect(score).not.toHaveBeenCalled();
  });

  it('samples 16 frames of a video and leaves no file behind', async () => {
    const { detection, frameCalls, discarded } = setup({});
    const outcome = await detection.analyzePostMedia(video);
    expect(outcome).toMatchObject({
      kind: 'result',
      result: { verdict: 'fake', framesSampled: 16, previewUri: null },
    });
    expect(frameCalls).toHaveLength(16);
    expect(new Set(discarded).size).toBe(17); // 16 frames and the video
  });

  it('does not download a video that is too long', async () => {
    const { detection, postFiles } = setup({});
    expect(
      await detection.analyzePostMedia({ ...video, durationSeconds: 30 }),
    ).toMatchObject({ kind: 'tooLong' });
    expect(postFiles.video).not.toHaveBeenCalled();
  });

  it('reports media that cannot be loaded', async () => {
    const { detection } = setup({ loadError: new Error('offline') });
    expect(await detection.analyzePostMedia(image)).toEqual({
      kind: 'loadFailed',
    });
    expect(await detection.analyzePostMedia(video)).toEqual({
      kind: 'loadFailed',
    });
  });

  it('keeps the preview of the last video check', async () => {
    const { detection, discarded } = setup({});
    await detection.analyzeVideo(clip(8));
    await detection.analyzePostMedia(image);
    expect(discarded).not.toContain('file:///frame-0.jpg');
  });

  it('runs checks one after another', async () => {
    const { detection, postFiles } = setup({});
    const first = detection.analyzeVideo(clip(8));
    const second = detection.analyzePostMedia(image);
    await Promise.resolve();
    expect(postFiles.image).not.toHaveBeenCalled();
    await first;
    expect(await second).toMatchObject({ kind: 'result' });
  });
});
