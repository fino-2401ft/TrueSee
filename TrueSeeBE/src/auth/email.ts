export const EMAIL_MAX_LENGTH = 254;

/** Trim + lowercase. Used for registration, lookups and rate-limit keys. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
