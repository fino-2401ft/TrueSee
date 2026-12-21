import { Asset } from 'expo-asset';
import { createOnnxModel, type OnnxModel } from './onnxModel';

type WebOrt = typeof import('onnxruntime-web/wasm');

/** Copied there by scripts/copy-onnx-runtime.js. */
const RUNTIME_FOLDER = '/ort/';

let runtime: Promise<WebOrt> | null = null;

/** The script defines a global `ort`. Metro cannot bundle this package. */
function loadRuntime(): Promise<WebOrt> {
  runtime ??= new Promise<WebOrt>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${RUNTIME_FOLDER}ort.wasm.min.js`;
    script.onload = () => {
      const { ort } = window as unknown as { ort: WebOrt };
      ort.env.wasm.wasmPaths = RUNTIME_FOLDER;
      // More threads need cross-origin isolation, which blocks other media.
      ort.env.wasm.numThreads = 1;
      resolve(ort);
    };
    script.onerror = () => {
      script.remove();
      runtime = null;
      reject(new Error('The model could not be loaded.'));
    };
    document.head.append(script);
  });
  return runtime;
}

/** A bundled model on ONNX Runtime Web, loaded when first used. */
export function createWebOnnxModel(asset: number): OnnxModel {
  const model = createOnnxModel(async () => ({
    ort: await loadRuntime(),
    source: Asset.fromModule(asset).uri,
  }));
  return {
    async run(...args) {
      // The model runs on the page's own thread: let the page draw first.
      await new Promise((resolve) => setTimeout(resolve));
      return model.run(...args);
    },
  };
}
