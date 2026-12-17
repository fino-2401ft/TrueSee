import { describe, expect, it } from '@jest/globals';
import { ErrorCode } from '../../src/common/error-codes.js';
import { CALL_RING_TIMEOUT_MS } from '../../src/calls/calls.service.js';

/**
 * Contract smoke for Phase 14 call error codes + clarified miss timeout.
 * Full device walkthroughs: specs/007-voice-video-calls/quickstart.md
 */
describe('calls contracts', () => {
  it('exposes call error codes including peer unavailable', () => {
    expect(ErrorCode.CALLS_NOT_CONFIGURED).toBe('CALLS_NOT_CONFIGURED');
    expect(ErrorCode.CALL_NOT_DIRECT).toBe('CALL_NOT_DIRECT');
    expect(ErrorCode.CALL_BUSY).toBe('CALL_BUSY');
    expect(ErrorCode.CALL_PEER_UNAVAILABLE).toBe('CALL_PEER_UNAVAILABLE');
    expect(ErrorCode.CALL_NOT_FOUND).toBe('CALL_NOT_FOUND');
    expect(ErrorCode.CALL_FORBIDDEN).toBe('CALL_FORBIDDEN');
    expect(ErrorCode.CALL_INVALID_STATE).toBe('CALL_INVALID_STATE');
  });

  it('uses 40 second ring timeout', () => {
    expect(CALL_RING_TIMEOUT_MS).toBe(40_000);
  });
});
