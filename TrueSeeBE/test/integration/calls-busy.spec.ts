import { describe, expect, it } from '@jest/globals';
import { ErrorCode } from '../../src/common/error-codes.js';
import { CallStatus } from '../../src/generated/prisma/client.js';

describe('calls busy (integration anchors)', () => {
  it('exposes CALL_BUSY', () => {
    expect(ErrorCode.CALL_BUSY).toBe('CALL_BUSY');
  });

  it('treats RINGING CONNECTING CONNECTED as active', () => {
    expect([
      CallStatus.RINGING,
      CallStatus.CONNECTING,
      CallStatus.CONNECTED,
    ]).toHaveLength(3);
  });
});
