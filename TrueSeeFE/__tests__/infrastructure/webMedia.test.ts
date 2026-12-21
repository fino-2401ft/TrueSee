import type { MediaPickResult } from '../../src/application/mediaPorts';
import {
  createWebMediaPicker,
  createWebUploader,
  fitImage,
} from '../../src/infrastructure/webMedia';

const mockPicker = { pickImage: jest.fn(), pickVideo: jest.fn() };
const mockUpload = jest.fn().mockResolvedValue({ ok: true, secureUrl: 'u' });
jest.mock('../../src/infrastructure/expoMediaPicker', () => ({
  createExpoMediaPicker: () => mockPicker,
}));
jest.mock('../../src/infrastructure/cloudinaryUpload', () => ({
  uploadImageToCloudinary: (...args: unknown[]) => mockUpload(...args) as never,
}));

const file = { size: 1 } as Blob;
const files = {
  read: jest.fn().mockResolvedValue(file),
  url: jest.fn(() => 'blob:new'),
  release: jest.fn(),
};

describe('fitImage', () => {
  it('keeps small photos and shrinks large ones', () => {
    expect(fitImage(800, 600, false)).toMatchObject({ outW: 800, outH: 600 });
    expect(fitImage(8192, 4096, false)).toMatchObject({
      outW: 2048,
      outH: 1024,
    });
    expect(fitImage(9000, 1, false).outH).toBe(1);
  });

  it('cuts the middle square for an avatar', () => {
    expect(fitImage(1000, 600, true)).toEqual({
      x: 200,
      y: 0,
      w: 600,
      h: 600,
      outW: 600,
      outH: 600,
    });
  });
});

describe('web media picker', () => {
  const picked = (media: object): MediaPickResult => ({
    kind: 'picked',
    media: { uri: 'blob:1', ...media },
  });

  it('does not offer a photo the browser cannot read', async () => {
    // Jest has no createImageBitmap, like a browser that fails to decode.
    mockPicker.pickImage.mockResolvedValue(
      picked({ mimeType: 'image/heic', base64: 'abc' }),
    );
    const result = await createWebMediaPicker(files).pickImage({ quality: 1 });
    expect(result).toMatchObject({ kind: 'picked' });
    expect(result.kind === 'picked' && result.media.base64).toBeUndefined();
  });

  it('reports no length for a video the browser cannot play', async () => {
    mockPicker.pickVideo.mockResolvedValue(picked({ durationSeconds: 0 }));
    const result = await createWebMediaPicker(files).pickVideo({});
    expect(result).toMatchObject({ media: { durationSeconds: null } });
  });
});

it('uploads the file itself, not its address', async () => {
  const signature = {} as never;
  await createWebUploader(files).upload(signature, {
    kind: 'file',
    uri: 'blob:1',
    mimeType: 'video/mp4',
    name: 'a.mp4',
  });
  expect(files.read).toHaveBeenCalledWith('blob:1');
  expect(mockUpload).toHaveBeenCalledWith(signature, file);
});
