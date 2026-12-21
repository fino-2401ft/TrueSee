// onnxruntime-web loads its .mjs and .wasm files at run time, which Metro cannot
// bundle, so they are served next to the app from public/ort.
const { copyFileSync, mkdirSync } = require('node:fs');
const { dirname, join } = require('node:path');

const from = dirname(require.resolve('onnxruntime-web/wasm'));
const to = join(__dirname, '..', 'public', 'ort');

mkdirSync(to, { recursive: true });
for (const file of [
  'ort.wasm.min.js',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
]) {
  copyFileSync(join(from, file), join(to, file));
}
