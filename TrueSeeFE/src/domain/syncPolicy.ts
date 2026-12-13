/**
 * Retry rules for the offline sync queue. Pure functions so they can be
 * unit-tested without SQLite or the network.
 */

export const SYNC_RETRY_BASE_MS = 2_000;
export const SYNC_RETRY_MAX_MS = 5 * 60_000;
/** Server-side (5xx / 429) failures allowed before an item is marked failed. */
export const SYNC_MAX_SERVER_ATTEMPTS = 8;

/**
 * - offline: no route to the server; retry on the next trigger, never give up.
 * - auth: the session was rejected; wait for the user to sign in again.
 * - transient: the server answered but may succeed later (5xx, 408, 429).
 * - permanent: the request itself is wrong (other 4xx); retrying cannot help.
 */
export type SyncFailureClass = 'offline' | 'auth' | 'transient' | 'permanent';

export type SyncFailureOutcome =
  | { kind: 'offline' }
  | { kind: 'rejected' }
  | { kind: 'failed'; status?: number };

export function classifySyncFailure(
  outcome: SyncFailureOutcome,
): SyncFailureClass {
  if (outcome.kind === 'offline') return 'offline';
  if (outcome.kind === 'rejected') return 'auth';
  const status = outcome.status;
  if (status === undefined) return 'transient';
  if (status >= 500 || status === 408 || status === 429) return 'transient';
  return 'permanent';
}

/** Exponential backoff: 2 s, 4 s, 8 s ... capped at 5 minutes. */
export function retryDelayMs(attempts: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(SYNC_RETRY_BASE_MS * 2 ** exponent, SYNC_RETRY_MAX_MS);
}
