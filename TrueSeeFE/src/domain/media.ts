/** Pure helpers for picked media; no Expo imports. */

export function isRemoteUrl(uri: string): boolean {
  return uri.startsWith('https://') || uri.startsWith('http://');
}

export function isDataUri(uri: string): boolean {
  return uri.startsWith('data:');
}

/**
 * Still picture of an uploaded video: Cloudinary serves a frame as .jpg.
 * A video that is only on this phone has none.
 */
export function videoCoverUrl(uri: string): string | null {
  return isRemoteUrl(uri) ? uri.replace(/\.[a-z0-9]+$/i, '.jpg') : null;
}

/** Mime type from the picker, else from the file extension, else `fallback`. */
export function guessMimeType(
  mimeType: string | undefined,
  uri: string,
  fallback: string,
): string {
  if (mimeType) return mimeType;
  if (isDataUri(uri)) {
    const match = /^data:([^;,]+)/.exec(uri);
    if (match?.[1]) return match[1];
  }
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  return fallback;
}

/**
 * Pickers report video length in milliseconds on most platforms; values of
 * 1000 or less are taken as seconds already.
 */
export function normalizeDurationSeconds(
  duration: number | null | undefined,
): number | null {
  if (duration == null) return null;
  return duration > 1000 ? duration / 1000 : duration;
}
