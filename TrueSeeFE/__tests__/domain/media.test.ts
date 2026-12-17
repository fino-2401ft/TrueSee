import {
  guessMimeType,
  isDataUri,
  isRemoteUrl,
  normalizeDurationSeconds,
  videoCoverUrl,
} from '../../src/domain/media';

describe('media helpers', () => {
  it('finds the still picture of an uploaded video', () => {
    expect(videoCoverUrl('https://cdn/video/upload/v1/a.mp4')).toBe(
      'https://cdn/video/upload/v1/a.jpg',
    );
    expect(videoCoverUrl('file:///a.mp4')).toBeNull();
  });

  it('prefers the picker mime type', () => {
    expect(guessMimeType('image/heic', 'file:///a.jpg', 'x')).toBe(
      'image/heic',
    );
  });

  it('reads the mime type of a data URI', () => {
    expect(guessMimeType(undefined, 'data:image/png;base64,AA', 'x')).toBe(
      'image/png',
    );
  });

  it('falls back to the extension, then the default', () => {
    expect(guessMimeType(undefined, 'file:///clip.MOV', 'x')).toBe(
      'video/quicktime',
    );
    expect(guessMimeType(undefined, 'content://media/42', 'image/jpeg')).toBe(
      'image/jpeg',
    );
  });

  it('tells remote URLs from local data', () => {
    expect(isRemoteUrl('https://cdn/a.jpg')).toBe(true);
    expect(isRemoteUrl('file:///a.jpg')).toBe(false);
    expect(isDataUri('data:image/png;base64,AA')).toBe(true);
  });

  it('converts picker durations to seconds', () => {
    expect(normalizeDurationSeconds(12_500)).toBe(12.5);
    expect(normalizeDurationSeconds(12)).toBe(12);
    expect(normalizeDurationSeconds(null)).toBeNull();
  });
});
