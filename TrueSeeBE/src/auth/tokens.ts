import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;

/** Opaque 32-byte random token, base64url encoded (43 chars). */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** SHA-256 hex digest; only hashes are ever stored. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
