import { describe, expect, it } from '@jest/globals';
import { ErrorCode } from '../../src/common/error-codes.js';

describe('calls peer unavailable (integration anchors)', () => {
  it('exposes CALL_PEER_UNAVAILABLE', () => {
    expect(ErrorCode.CALL_PEER_UNAVAILABLE).toBe('CALL_PEER_UNAVAILABLE');
  });
});
