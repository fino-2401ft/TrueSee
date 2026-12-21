import { Asset } from 'expo-asset';
import { createOnnxModel, type OnnxModel } from './onnxModel';

type OrtModule = typeof import('onnxruntime-react-native');

/** A bundled model on the phone's ONNX Runtime. */
export function createNativeOnnxModel(asset: number): OnnxModel {
  return createOnnxModel(async () => {
    const [file] = await Asset.loadAsync(asset);
    const source = file?.localUri ?? file?.uri;
    if (!source) throw new Error('Model file is missing.');
    // Required on first use, not at startup: if the native runtime is missing,
    // only this feature fails. A synchronous require keeps the module in the
    // main bundle (import() becomes a separate bundle Metro must fetch).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ort = require('onnxruntime-react-native') as OrtModule;
    return { ort, source };
  });
}
