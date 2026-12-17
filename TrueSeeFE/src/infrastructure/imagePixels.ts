import { decode } from 'jpeg-js';

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = (() => {
  const table = new Uint8Array(256).fill(255);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

/** Decodes standard base64 (no data: prefix) into bytes, without Buffer/atob. */
export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let byte = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)] ?? 0;
    const b = LOOKUP[clean.charCodeAt(i + 1)] ?? 0;
    const c = i + 2 < clean.length ? (LOOKUP[clean.charCodeAt(i + 2)] ?? 0) : 0;
    const d = i + 3 < clean.length ? (LOOKUP[clean.charCodeAt(i + 3)] ?? 0) : 0;
    out[byte++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) out[byte++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) out[byte++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, byte);
}

/**
 * Decodes a JPEG to RGB values 0..255 as floats, row-major HWC: the layout
 * the ONNX model takes ("faces": float32 [N, H, W, 3]). With `oversample` the
 * JPEG is that many times larger and each block of pixels is averaged.
 */
export function jpegToRgbFloat(
  jpeg: Uint8Array,
  width: number,
  height: number,
  oversample = 1,
): Float32Array {
  const expectedWidth = width * oversample;
  const expectedHeight = height * oversample;
  const image = decode(jpeg, { useTArray: true, formatAsRGBA: false });
  if (image.width !== expectedWidth || image.height !== expectedHeight) {
    throw new Error(
      `Face crop is ${image.width}x${image.height}, expected ${expectedWidth}x${expectedHeight}.`,
    );
  }
  if (oversample === 1) return Float32Array.from(image.data);

  const out = new Float32Array(width * height * 3);
  const blockArea = oversample * oversample;
  for (let y = 0, from = 0; y < expectedHeight; y += 1) {
    const row = Math.floor(y / oversample) * width;
    for (let x = 0; x < expectedWidth; x += 1, from += 3) {
      const to = (row + Math.floor(x / oversample)) * 3;
      out[to]! += image.data[from]! / blockArea;
      out[to + 1]! += image.data[from + 1]! / blockArea;
      out[to + 2]! += image.data[from + 2]! / blockArea;
    }
  }
  return out;
}
