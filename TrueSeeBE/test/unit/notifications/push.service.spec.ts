import { describe, expect, it } from '@jest/globals';
import { PushService } from '../../../src/notifications/push.service.js';

describe('PushService.shouldNotify', () => {
  const service = new PushService(
    { listTokensForUser: () => Promise.resolve([]) } as never,
    { get: () => undefined } as never,
  );

  it('skips self notifications', () => {
    expect(service.shouldNotify('user-a', 'user-a')).toBe(false);
  });

  it('allows notify when actor differs from recipient', () => {
    expect(service.shouldNotify('user-a', 'user-b')).toBe(true);
  });
});
