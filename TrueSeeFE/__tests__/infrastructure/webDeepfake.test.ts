import type { OnnxModel } from '../../src/infrastructure/onnxModel';
import { createOnnxFakeScorer } from '../../src/infrastructure/onnxFakeScorer';
import { toBgrPlanes, toRgb } from '../../src/infrastructure/webFaceCropper';
import { yunetFaces } from '../../src/infrastructure/yunetFaces';

/** Empty grids, with faces placed as [stride, column, row, size, confidence]. */
function yunetOutput(faces: [number, number, number, number, number][]) {
  const output: Record<string, Float32Array> = {};
  for (const stride of [8, 16, 32]) {
    const cells = (640 / stride) ** 2;
    output[`cls_${stride}`] = new Float32Array(cells);
    output[`obj_${stride}`] = new Float32Array(cells);
    output[`bbox_${stride}`] = new Float32Array(cells * 4);
  }
  for (const [stride, column, row, size, confidence] of faces) {
    const i = row * (640 / stride) + column;
    output[`cls_${stride}`]![i] = confidence;
    output[`obj_${stride}`]![i] = confidence;
    const log = Math.log(size / stride);
    output[`bbox_${stride}`]!.set([0.5, 0.5, log, log], i * 4);
  }
  return output;
}

describe('face boxes of the browser', () => {
  it('reads boxes from the grids and leaves out weak ones', () => {
    const [face, ...rest] = yunetFaces(
      yunetOutput([
        [16, 10, 5, 80, 0.9],
        [32, 1, 1, 60, 0.5],
      ]),
    );
    expect(rest).toEqual([]);
    expect(face!.left).toBeCloseTo(168 - 40, 3);
    expect(face!.top).toBeCloseTo(88 - 40, 3);
    expect(face!.width).toBeCloseTo(80, 3);
    expect(face!.height).toBeCloseTo(80, 3);
  });

  it('keeps one box per face, the most certain one', () => {
    const faces = yunetFaces(
      yunetOutput([
        [16, 10, 5, 90, 0.7],
        [16, 11, 5, 80, 0.9],
        [8, 60, 60, 40, 0.8],
      ]),
    );
    expect(faces.map((f) => Math.round(f.width))).toEqual([80, 40]);
  });
});

describe('pixels for the models', () => {
  const rgba = [1, 2, 3, 255, 4, 5, 6, 255];

  it('orders them for each model', () => {
    expect(Array.from(toBgrPlanes(rgba))).toEqual([3, 6, 2, 5, 1, 4]);
    expect(Array.from(toRgb(rgba))).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('fake scores', () => {
  const face = (value: number) =>
    new Float32Array(224 * 224 * 3).fill(value / 10);

  function setup() {
    const run = jest.fn<
      ReturnType<OnnxModel['run']>,
      Parameters<OnnxModel['run']>
    >((_name, values, dims) =>
      Promise.resolve({
        fake_score: Float32Array.from(
          { length: dims[0]! },
          (_, i) => values[i * 224 * 224 * 3]!,
        ),
      }),
    );
    return { run, model: { run } };
  }

  it('are the same in one batch and one face at a time', async () => {
    const { run, model } = setup();
    const faces = [face(1), face(2), face(3)];
    const together = await createOnnxFakeScorer(model).score(faces);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]![2]).toEqual([3, 224, 224, 3]);
    expect(await createOnnxFakeScorer(model, 1).score(faces)).toEqual(together);
    expect(run).toHaveBeenCalledTimes(4);
    expect(together[2]).toBeCloseTo(0.3);
  });

  it('need no model when there is no face', async () => {
    const { run, model } = setup();
    expect(await createOnnxFakeScorer(model).score([])).toEqual([]);
    expect(run).not.toHaveBeenCalled();
  });

  it('refuse a crop of the wrong size', async () => {
    const { model } = setup();
    await expect(
      createOnnxFakeScorer(model).score([new Float32Array(3)]),
    ).rejects.toThrow('wrong size');
  });
});
