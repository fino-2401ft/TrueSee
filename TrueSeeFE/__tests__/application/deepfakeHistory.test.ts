import { createDeepfakeHistory } from '../../src/application/deepfakeHistory';
import type { DeepfakeResult } from '../../src/application/deepfakeDetection';

const result = (score: number): DeepfakeResult => ({
  verdict: score > 0.61 ? 'fake' : 'real',
  score,
  frameScores: [score],
  framesSampled: 16,
  facesFound: 16,
  durationSeconds: 6,
  elapsedMs: 100,
  thresholds: { low: 0.09, high: 0.61 },
  previewUri: 'file:///cache/frame.jpg',
});

function setup() {
  const values = new Map<string, string>();
  const files = new Set<string>();
  let userId: string | null = 'maya';
  let clock = Date.parse('2026-12-18T00:00:00.000Z');
  const history = createDeepfakeHistory({
    store: {
      getSyncState: (user, key) =>
        Promise.resolve(values.get(`${user}/${key}`) ?? null),
      setSyncState: (user, key, value) => {
        values.set(`${user}/${key}`, value);
        return Promise.resolve();
      },
    },
    files: {
      keep: (_uri, name) => {
        const copy = `file:///kept/${name}.jpg`;
        files.add(copy);
        return Promise.resolve(copy);
      },
      open: (uri) => Promise.resolve(files.has(uri) ? uri : null),
      discard: (uri) => files.delete(uri),
    },
    getUserId: () => userId,
    now: () => (clock += 1000),
  });
  return {
    history,
    values,
    files,
    signInAs: (id: string | null) => (userId = id),
  };
}

const video = (fileName: string) => ({ uri: 'file:///v.mp4', fileName });

describe('deepfake history', () => {
  it('keeps the last 5 checks, newest first, and drops old pictures', async () => {
    const { history, files } = setup();
    for (let i = 1; i <= 7; i += 1) {
      await history.add(video(`${i}.mp4`), result(i / 10));
    }
    const entries = await history.list();
    expect(entries.map((e) => e.fileName)).toEqual([
      '7.mp4',
      '6.mp4',
      '5.mp4',
      '4.mp4',
      '3.mp4',
    ]);
    expect(entries[0]).toMatchObject({ verdict: 'fake', score: 0.7 });
    expect(files).toEqual(new Set(entries.map((e) => e.thumbnailUri)));
  });

  it('is separate for each account', async () => {
    const { history, signInAs } = setup();
    await history.add(video('maya.mp4'), result(0.9));
    signInAs('kenji');
    expect(await history.list()).toEqual([]);
    signInAs(null);
    expect(await history.add(video('x.mp4'), result(0.9))).toEqual([]);
    signInAs('maya');
    expect(await history.list()).toHaveLength(1);
  });

  it('shows an entry without its picture when the file is gone', async () => {
    const { history, files } = setup();
    await history.add(video('a.mp4'), result(0.9));
    files.clear();
    expect(await history.list()).toMatchObject([{ thumbnailUri: null }]);
  });

  it('starts empty when the stored value is damaged', async () => {
    const { history, values } = setup();
    values.set('maya/deepfake_history', '{oops');
    expect(await history.list()).toEqual([]);
    values.set('maya/deepfake_history', '[{"id":1},null]');
    expect(await history.list()).toEqual([]);
  });
});
