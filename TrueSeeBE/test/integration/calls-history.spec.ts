import { describe, expect, it } from '@jest/globals';
import { callListQuerySchema } from '../../src/calls/calls.schemas.js';

describe('calls history (integration anchors)', () => {
  it('requires conversationId on list query', () => {
    const parsed = callListQuerySchema.safeParse({ limit: 20 });
    expect(parsed.success).toBe(false);
    const ok = callListQuerySchema.safeParse({
      conversationId: '33333333-3333-4333-a333-333333333333',
      limit: 20,
    });
    expect(ok.success).toBe(true);
  });
});
