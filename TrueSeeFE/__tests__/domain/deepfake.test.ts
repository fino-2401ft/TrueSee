import {
  checkVideoLength,
  DEEPFAKE_THRESHOLDS,
  largestFace,
  meanScore,
  padFaceBox,
  sampleTimesMs,
  verdictFromScore,
} from '../../src/domain/deepfake';

describe('deepfake rules', () => {
  it('maps a score to real, uncertain or fake with the calibrated thresholds', () => {
    expect(DEEPFAKE_THRESHOLDS).toEqual({ low: 0.09, high: 0.61 });
    expect(verdictFromScore(0.02)).toBe('real');
    expect(verdictFromScore(0.09)).toBe('uncertain');
    expect(verdictFromScore(0.4)).toBe('uncertain');
    expect(verdictFromScore(0.61)).toBe('uncertain');
    expect(verdictFromScore(0.97)).toBe('fake');
  });

  it('accepts clips up to 10 s, with a little slack', () => {
    expect(checkVideoLength(9.5)).toEqual({ kind: 'ok', durationSeconds: 9.5 });
    expect(checkVideoLength(10.02).kind).toBe('ok');
    expect(checkVideoLength(10.5)).toEqual({
      kind: 'tooLong',
      durationSeconds: 10.5,
    });
  });

  it('refuses clips of unknown length', () => {
    expect(checkVideoLength(null).kind).toBe('unknown');
    expect(checkVideoLength(undefined).kind).toBe('unknown');
    expect(checkVideoLength(0).kind).toBe('unknown');
    expect(checkVideoLength(Number.NaN).kind).toBe('unknown');
  });

  it('samples 16 evenly spaced frames that stay inside the clip', () => {
    const times = sampleTimesMs(10);
    expect(times).toHaveLength(16);
    expect(times[0]).toBe(0);
    expect(times[15]).toBe(9900);
    for (let i = 1; i < times.length; i += 1) {
      expect(times[i]!).toBeGreaterThan(times[i - 1]!);
    }
  });

  it('samples a single frame from a clip too short to spread', () => {
    expect(sampleTimesMs(0.05)).toEqual([0]);
  });

  it('averages frame scores', () => {
    expect(meanScore([0.2, 0.4, 0.9])).toBeCloseTo(0.5);
    expect(meanScore([])).toBeNaN();
  });

  it('pads a face box by 20% of its longer side and clamps it to the image', () => {
    expect(
      padFaceBox({ left: 100, top: 100, width: 100, height: 80 }, 640, 480),
    ).toEqual({ left: 80, top: 80, width: 140, height: 120 });
    expect(
      padFaceBox({ left: 5, top: 10, width: 100, height: 100 }, 110, 100),
    ).toEqual({ left: 0, top: 0, width: 110, height: 100 });
  });

  it('picks the largest face', () => {
    const small = {
      id: 'a',
      frame: { left: 0, top: 0, width: 10, height: 10 },
    };
    const big = { id: 'b', frame: { left: 0, top: 0, width: 50, height: 40 } };
    expect(largestFace([small, big])?.id).toBe('b');
    expect(largestFace([])).toBeNull();
  });
});
