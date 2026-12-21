import type { FakeScorer } from '../application/deepfakeDetection';
import { DEEPFAKE_INPUT_SIZE } from '../domain/deepfake';
import type { OnnxModel } from './onnxModel';

const FACE_VALUES = DEEPFAKE_INPUT_SIZE * DEEPFAKE_INPUT_SIZE * 3;

/**
 * TrueSee B0-mix detector (EfficientNet-B0), exported by
 * models/export_onnx.py; phones and browsers run the same file. Input "faces":
 * float32 [N, 224, 224, 3] raw RGB 0..255 (normalisation is inside the graph).
 * Output "fake_score": float32 [N].
 */
export function createOnnxFakeScorer(
  model: OnnxModel,
  batchSize = Number.POSITIVE_INFINITY,
): FakeScorer {
  async function scoreBatch(faces: readonly Float32Array[]): Promise<number[]> {
    const input = new Float32Array(faces.length * FACE_VALUES);
    faces.forEach((face, i) => {
      if (face.length !== FACE_VALUES) {
        throw new Error('Face crop has the wrong size for the model.');
      }
      input.set(face, i * FACE_VALUES);
    });
    const { fake_score: scores } = await model.run('faces', input, [
      faces.length,
      DEEPFAKE_INPUT_SIZE,
      DEEPFAKE_INPUT_SIZE,
      3,
    ]);
    if (!scores) throw new Error('The model returned no score.');
    return Array.from(scores);
  }

  return {
    async score(faces) {
      const size = Math.min(batchSize, faces.length);
      const scores: number[] = [];
      for (let i = 0; i < faces.length; i += size) {
        scores.push(...(await scoreBatch(faces.slice(i, i + size))));
      }
      return scores;
    },
  };
}
