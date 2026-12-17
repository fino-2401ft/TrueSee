import { createPostDeepfakeChecks } from '../../src/application/postDeepfakeChecks';
import type { PostMediaOutcome } from '../../src/application/deepfakeDetection';
import type { PostMedia } from '../../src/domain/post';

const media: PostMedia = {
  id: 'm1',
  mediaType: 'IMAGE',
  url: 'https://example.com/a.jpg',
};

const fake: PostMediaOutcome = {
  kind: 'result',
  result: {
    verdict: 'fake',
    score: 0.87,
    frameScores: [0.87],
    framesSampled: 1,
    facesFound: 1,
    durationSeconds: 0,
    elapsedMs: 10,
    thresholds: { low: 0.09, high: 0.61 },
    previewUri: null,
  },
};

describe('deepfake checks of posts', () => {
  it('shows work in progress, then the verdict and score', async () => {
    const checks = createPostDeepfakeChecks(() => Promise.resolve(fake));
    const done = checks.check(media);
    expect(checks.store.getState().checks[media.url]).toEqual({
      kind: 'working',
    });
    await done;
    expect(checks.store.getState().checks[media.url]).toEqual({
      kind: 'result',
      verdict: 'fake',
      score: 0.87,
    });
  });

  it('checks a post once, also when pressed twice', async () => {
    const analyze = jest.fn(() => Promise.resolve(fake));
    const checks = createPostDeepfakeChecks(analyze);
    await Promise.all([checks.check(media), checks.check(media)]);
    await checks.check(media);
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('can be tried again after a loading problem or a crash', async () => {
    const analyze = jest
      .fn<Promise<PostMediaOutcome>, [PostMedia]>()
      .mockResolvedValueOnce({ kind: 'loadFailed' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(fake);
    const checks = createPostDeepfakeChecks(analyze);
    await checks.check(media);
    expect(checks.store.getState().checks[media.url]).toEqual({
      kind: 'problem',
      problem: 'loadFailed',
    });
    await checks.check(media);
    expect(checks.store.getState().checks[media.url]).toEqual({
      kind: 'problem',
      problem: 'error',
    });
    await checks.check(media);
    expect(checks.store.getState().checks[media.url]?.kind).toBe('result');
  });

  it('does not repeat a check that found no face', async () => {
    const analyze = jest.fn(() =>
      Promise.resolve<PostMediaOutcome>({
        kind: 'noFace',
        framesSampled: 1,
        facesFound: 0,
      }),
    );
    const checks = createPostDeepfakeChecks(analyze);
    await checks.check(media);
    await checks.check(media);
    expect(analyze).toHaveBeenCalledTimes(1);
  });
});
