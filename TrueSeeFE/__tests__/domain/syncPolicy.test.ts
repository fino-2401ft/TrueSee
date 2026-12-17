import {
  classifySyncFailure,
  retryDelayMs,
  SYNC_RETRY_MAX_MS,
} from '../../src/domain/syncPolicy';

describe('classifySyncFailure', () => {
  it.each([
    [{ kind: 'offline' as const }, 'offline'],
    [{ kind: 'rejected' as const }, 'auth'],
    [{ kind: 'failed' as const, status: 500 }, 'transient'],
    [{ kind: 'failed' as const, status: 503 }, 'transient'],
    [{ kind: 'failed' as const, status: 429 }, 'transient'],
    [{ kind: 'failed' as const, status: 408 }, 'transient'],
    [{ kind: 'failed' as const }, 'transient'],
    [{ kind: 'failed' as const, status: 400 }, 'permanent'],
    [{ kind: 'failed' as const, status: 403 }, 'permanent'],
    [{ kind: 'failed' as const, status: 404 }, 'permanent'],
    [{ kind: 'failed' as const, status: 422 }, 'permanent'],
  ])('%j is %s', (outcome, expected) => {
    expect(classifySyncFailure(outcome)).toBe(expected);
  });
});

describe('retryDelayMs', () => {
  it('doubles from 2 seconds', () => {
    expect([1, 2, 3, 4].map(retryDelayMs)).toEqual([
      2_000, 4_000, 8_000, 16_000,
    ]);
  });

  it('is capped at 5 minutes', () => {
    expect(retryDelayMs(30)).toBe(SYNC_RETRY_MAX_MS);
    expect(SYNC_RETRY_MAX_MS).toBe(300_000);
  });
});
