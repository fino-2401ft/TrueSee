import { encode } from 'jpeg-js';
import {
  base64ToBytes,
  jpegToRgbFloat,
} from '../../src/infrastructure/imagePixels';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

describe('image pixels', () => {
  it('decodes base64 of every padding length', () => {
    for (const text of ['', 'a', 'ab', 'abc', 'abcd', 'TrueSee deepfake']) {
      const bytes = new TextEncoder().encode(text);
      expect(Array.from(base64ToBytes(toBase64(bytes)))).toEqual(
        Array.from(bytes),
      );
    }
  });

  it('decodes all byte values', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(Array.from(base64ToBytes(toBase64(bytes)))).toEqual(
      Array.from(bytes),
    );
  });

  it('turns a JPEG into RGB floats in HWC order', () => {
    const width = 4;
    const height = 2;
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      rgba.set([200, 40, 120, 255], i * 4);
    }
    const jpeg = encode({ data: rgba, width, height }, 100).data;
    const pixels = jpegToRgbFloat(Uint8Array.from(jpeg), width, height);
    expect(pixels).toBeInstanceOf(Float32Array);
    expect(pixels).toHaveLength(width * height * 3);
    // JPEG is lossy: allow a few levels of error per channel.
    expect(pixels[0]!).toBeGreaterThan(190);
    expect(pixels[1]!).toBeLessThan(55);
    expect(Math.abs(pixels[2]! - 120)).toBeLessThan(12);
  });

  it('averages an oversampled JPEG down to the requested size', () => {
    const rgba = new Uint8Array(16 * 16 * 4).fill(255);
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        // Left half mid grey; right half black and white columns.
        const v = x < 8 ? 100 : x % 2 === 0 ? 0 : 255;
        rgba.set([v, v, v], (y * 16 + x) * 4);
      }
    }
    const jpeg = encode({ data: rgba, width: 16, height: 16 }, 100).data;
    const pixels = jpegToRgbFloat(Uint8Array.from(jpeg), 8, 8, 2);
    expect(pixels).toHaveLength(8 * 8 * 3);
    expect(Math.abs(pixels[0]! - 100)).toBeLessThan(4);
    expect(Math.abs(pixels[7 * 3]! - 127.5)).toBeLessThan(4);
  });

  it('refuses a crop of the wrong size', () => {
    const rgba = new Uint8Array(2 * 2 * 4).fill(128);
    const jpeg = encode({ data: rgba, width: 2, height: 2 }, 90).data;
    expect(() => jpegToRgbFloat(Uint8Array.from(jpeg), 224, 224)).toThrow(
      /expected 224x224/,
    );
  });
});
