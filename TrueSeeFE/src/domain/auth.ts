export interface AuthUser {
  id: string;
  email: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  bio?: string | null;
  category?: string | null;
  location?: string | null;
  website?: string | null;
  work?: string | null;
  isVerified?: boolean;
  createdAt?: string;
  postsCount?: number;
  followerCount?: number;
  followingCount?: number;
}

export interface StoredSession {
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
  user: AuthUser;
}

export type AuthErrorCode =
  | 'EMAIL_INVALID'
  | 'PASSWORD_POLICY_VIOLATION'
  | 'EMAIL_ALREADY_REGISTERED'
  | 'INVALID_CREDENTIALS'
  | 'TOO_MANY_SIGN_IN_ATTEMPTS'
  | 'VALIDATION_FAILED'
  | 'INVALID_REFRESH_TOKEN'
  | 'UNAUTHENTICATED'
  | 'NETWORK'
  | 'UNKNOWN';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length > 0 && email.length <= 254 && EMAIL_RE.test(email);
}

export function validatePassword(password: string): boolean {
  if (password.length < 8 || password.length > 128) return false;
  return /[A-Za-z]/.test(password) && /[0-9]/.test(password);
}

export function messageForError(
  code: string,
  retryAfterSeconds?: number,
): string {
  switch (code) {
    case 'EMAIL_INVALID':
      return 'Enter a valid email address.';
    case 'PASSWORD_POLICY_VIOLATION':
      return 'Password must be at least 8 characters and include a letter and a number.';
    case 'EMAIL_ALREADY_REGISTERED':
      return 'An account with this email already exists.';
    case 'INVALID_CREDENTIALS':
      return 'Email or password is incorrect.';
    case 'TOO_MANY_SIGN_IN_ATTEMPTS': {
      const seconds = retryAfterSeconds ?? 60;
      const minutes = Math.max(1, Math.ceil(seconds / 60));
      return `Too many attempts. Try again in ${minutes} minutes.`;
    }
    case 'VALIDATION_FAILED':
      return 'Please check the form and try again.';
    case 'NETWORK':
      return 'Cannot reach the server. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
