import { describe, expect, it } from '@jest/globals';
import { ErrorCode } from '../../src/common/error-codes.js';

describe('catch-up social error codes', () => {
  it('exposes video duration and forbidden codes used by posts catch-up', () => {
    expect(ErrorCode.VIDEO_DURATION_EXCEEDED).toBe('VIDEO_DURATION_EXCEEDED');
    expect(ErrorCode.VIDEO_DURATION_MISSING).toBe('VIDEO_DURATION_MISSING');
    expect(ErrorCode.FORBIDDEN).toBe('FORBIDDEN');
    expect(ErrorCode.VALIDATION_FAILED).toBe('VALIDATION_FAILED');
  });
});
