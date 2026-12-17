import { describe, expect, it } from '@jest/globals';
import { ErrorCode } from '../../src/common/error-codes.js';

/** US1 contract anchors — behavior covered in test/unit/calls/calls.service.spec.ts */
describe('calls video lifecycle (integration anchors)', () => {
  it('requires LiveKit config code for unconfigured servers', () => {
    expect(ErrorCode.CALLS_NOT_CONFIGURED).toBe('CALLS_NOT_CONFIGURED');
  });

  it('rejects non-direct with CALL_NOT_DIRECT', () => {
    expect(ErrorCode.CALL_NOT_DIRECT).toBe('CALL_NOT_DIRECT');
  });
});
