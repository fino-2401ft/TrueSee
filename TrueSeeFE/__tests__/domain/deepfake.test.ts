import {
  checkVideoLength,
  faceCropBox,
  DEEPFAKE_THRESHOLDS,
  largestFace,
  meanScore,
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

  it('cuts a square around a tall face box, so the face is not stretched', () => {
    const box = faceCropBox(
      { left: 300, top: 200, width: 150, height: 200 },
      1920,
      1080,
    );
    expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
    expect(box.width).toBeGreaterThan(200); // margin around the whole face
    expect(box.left + box.width / 2).toBeCloseTo(375, 0); // centred sideways
    expect(box.top).toBeLessThan(200);
  });

  it('clamps the crop to the image', () => {
    expect(
      faceCropBox({ left: 0, top: 0, width: 90, height: 120 }, 100, 110),
    ).toEqual({ left: 0, top: 0, width: 100, height: 110 });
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
