export type ProfileErrorCode =
  | 'USERNAME_INVALID'
  | 'USERNAME_TAKEN'
  | 'DISPLAY_NAME_INVALID'
  | 'BIO_INVALID'
  | 'AVATAR_URL_INVALID'
  | 'UPLOAD_PURPOSE_UNSUPPORTED'
  | 'UPLOAD_CONFIG_MISSING'
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'NETWORK'
  | 'UNKNOWN';

export interface PublicProfile {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  coverUrl?: string | null;
  bio: string | null;
  category?: string | null;
  location?: string | null;
  website?: string | null;
  work?: string | null;
  isVerified?: boolean;
  createdAt: string;
  postsCount?: number;
  followerCount?: number;
  followingCount?: number;
  isFollowedByMe?: boolean;
}

export interface ProfileFields {
  username?: string | null;
  displayName?: string | null;
}

export function isProfileComplete(user: ProfileFields): boolean {
  return Boolean(user.username && user.displayName);
}

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): boolean {
  return USERNAME_RE.test(normalizeUsername(raw));
}

export function normalizeDisplayName(raw: string): string {
  return raw.trim();
}

export function validateDisplayName(raw: string): boolean {
  const value = normalizeDisplayName(raw);
  return value.length >= 1 && value.length <= 50;
}

export function validateBio(raw: string): boolean {
  return raw.trim().length <= 160;
}

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_MIME = new Set(['image/jpeg', 'image/png']);

export function inferImageMime(
  mime: string | undefined,
  uri: string | undefined,
  fileName: string | undefined,
): string | undefined {
  if (mime && AVATAR_MIME.has(mime.toLowerCase())) {
    return mime.toLowerCase();
  }
  const name = `${fileName ?? ''} ${uri ?? ''}`.toLowerCase();
  if (name.includes('.png')) return 'image/png';
  if (name.includes('.jpg') || name.includes('.jpeg')) return 'image/jpeg';
  // Android content:// URIs often omit mimeType; default to jpeg for gallery picks.
  if (uri?.startsWith('content://') || uri?.startsWith('file://')) {
    return 'image/jpeg';
  }
  return undefined;
}

/** Size may be missing on Android; reject only when a known size exceeds the limit. */
export function validateAvatarAsset(
  mime: string | undefined,
  size: number | undefined,
): boolean {
  if (!mime || !AVATAR_MIME.has(mime.toLowerCase())) return false;
  if (size !== undefined && (size <= 0 || size > AVATAR_MAX_BYTES))
    return false;
  return true;
}

export function messageForProfileError(code: string): string {
  switch (code) {
    case 'USERNAME_INVALID':
      return 'Username must be 3–30 characters: letters, numbers, or underscore.';
    case 'USERNAME_TAKEN':
      return 'That username is already taken.';
    case 'DISPLAY_NAME_INVALID':
      return 'Enter a display name up to 50 characters.';
    case 'BIO_INVALID':
      return 'Bio must be 160 characters or fewer.';
    case 'AVATAR_URL_INVALID':
      return 'That avatar could not be saved. Try another photo.';
    case 'UPLOAD_CONFIG_MISSING':
      return 'Avatar upload is unavailable right now. You can still save your profile text.';
    case 'UPLOAD_PURPOSE_UNSUPPORTED':
      return 'This upload type is not supported.';
    case 'VALIDATION_FAILED':
      return 'Please check the form and try again.';
    case 'UNAUTHENTICATED':
      return 'Your session expired. Please sign in again.';
    case 'NETWORK':
      return 'Cannot reach the server. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
