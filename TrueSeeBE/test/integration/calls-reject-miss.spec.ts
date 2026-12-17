import { describe, expect, it } from '@jest/globals';
import { CALL_RING_TIMEOUT_MS } from '../../src/calls/calls.service.js';
import { CallStatus } from '../../src/generated/prisma/client.js';

describe('calls reject/miss (integration anchors)', () => {
  it('miss timeout is 20 seconds', () => {
    expect(CALL_RING_TIMEOUT_MS).toBe(20_000);
  });

  it('exposes REJECTED and MISSED statuses', () => {
    expect(CallStatus.REJECTED).toBe('REJECTED');
    expect(CallStatus.MISSED).toBe('MISSED');
  });
});
