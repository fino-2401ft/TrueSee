import { describe, expect, it } from '@jest/globals';
import { CallMediaType } from '../../src/generated/prisma/client.js';

describe('calls voice (integration anchors)', () => {
  it('supports VOICE media type distinct from VIDEO', () => {
    expect(CallMediaType.VOICE).toBe('VOICE');
    expect(CallMediaType.VIDEO).toBe('VIDEO');
  });
});
