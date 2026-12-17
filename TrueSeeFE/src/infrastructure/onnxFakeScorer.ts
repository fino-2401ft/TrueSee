import { Asset } from 'expo-asset';
import type { FakeScorer } from '../application/deepfakeDetection';
import { DEEPFAKE_INPUT_SIZE } from '../domain/deepfake';
/*
 * TrueSee B0-mix detector (EfficientNet-B0), exported by
 * models/export_onnx.py. Input "faces": float32 [N, 224, 224, 3] raw RGB
 * 0..255 (normalisation is inside the graph). Output "fake_score": float32 [N].
 */
import MODEL_ASSET from '../../assets/models/truesee_b0.onnx';

type OrtModule = typeof import('onnxruntime-react-native');
type Session = import('onnxruntime-react-native').InferenceSession;

const FACE_VALUES = DEEPFAKE_INPUT_SIZE * DEEPFAKE_INPUT_SIZE * 3;

// Required on first use, not at startup: if the native runtime is missing,
// only this feature fails. A synchronous require keeps the module in the main
// bundle (a dynamic import() becomes a separate bundle Metro must fetch).
let ort: OrtModule | null = null;
function runtime(): OrtModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ort ??= require('onnxruntime-react-native') as OrtModule;
  return ort;
}

export function createOnnxFakeScorer(): FakeScorer {
  let session: Promise<Session> | null = null;

  function load(): Promise<Session> {
    session ??= (async () => {
      const [asset] = await Asset.loadAsync(MODEL_ASSET);
      const path = asset?.localUri ?? asset?.uri;
      if (!path) throw new Error('Deepfake model file is missing.');
      return runtime().InferenceSession.create(path);
    })().catch((err: unknown) => {
      session = null; // allow a retry after a failed load
      throw err;
    });
    return session;
  }

  return {
    async score(faces) {
      if (faces.length === 0) return [];
      const input = new Float32Array(faces.length * FACE_VALUES);
      faces.forEach((face, i) => {
        if (face.length !== FACE_VALUES) {
          throw new Error('Face crop has the wrong size for the model.');
        }
        input.set(face, i * FACE_VALUES);
      });
      const model = await load();
      const { Tensor } = runtime();
      const output = await model.run({
        faces: new Tensor('float32', input, [
          faces.length,
          DEEPFAKE_INPUT_SIZE,
          DEEPFAKE_INPUT_SIZE,
          3,
        ]),
      });
      const scores = output.fake_score;
      if (!scores) throw new Error('The model returned no score.');
      return Array.from(scores.data as Float32Array);
    },
  };
}
