import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  PushService,
  type PushPayload,
} from '../../../src/notifications/push.service.js';
import type { FcmResult } from '../../../src/notifications/fcm.client.js';

const message: PushPayload = {
  kind: 'MESSAGE',
  recipientId: 'user-a',
  actorId: 'user-b',
  conversationId: 'conv-1',
  title: 'Maya Lin',
  body: 'Sent you a message',
};

describe('PushService', () => {
  const send =
    jest.fn<
      (
        token: string,
        data: Record<string, string>,
        ttl: number,
      ) => Promise<FcmResult>
    >();
  const devices = {
    listTokensForUser: jest.fn(() =>
      Promise.resolve([{ token: 'one' }, { token: 'two' }]),
    ),
    deleteByToken: jest.fn((_token: string) => Promise.resolve({ count: 1 })),
  };
  const fcm = { isConfigured: true, send };
  const service = new PushService(devices as never, fcm as never);

  beforeEach(() => {
    jest.clearAllMocks();
    fcm.isConfigured = true;
    send.mockResolvedValue('sent');
  });

  it('sends to every device of the recipient, without the actor id', async () => {
    expect(await service.notify(message)).toBe(2);
    const data = {
      kind: 'MESSAGE',
      recipientId: 'user-a',
      conversationId: 'conv-1',
      title: 'Maya Lin',
      body: 'Sent you a message',
    };
    expect(send).toHaveBeenCalledWith('one', data, 86_400);
    expect(send).toHaveBeenCalledWith('two', data, 86_400);
  });

  it('does not let a call ring a phone that wakes up too late', async () => {
    await service.notify({
      kind: 'CALL',
      recipientId: 'user-a',
      actorId: 'user-b',
      callId: 'call-1',
      conversationId: 'conv-1',
      mediaType: 'VIDEO',
      callerName: 'Maya Lin',
      declineToken: 'secret',
    });
    expect(send.mock.calls[0]?.[2]).toBe(30);
  });

  it('skips self notifications', async () => {
    expect(await service.notify({ ...message, actorId: 'user-a' })).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing when Firebase is not configured', async () => {
    fcm.isConfigured = false;
    expect(await service.notify(message)).toBe(0);
    expect(devices.listTokensForUser).not.toHaveBeenCalled();
  });

  it('forgets a device that no longer has the app', async () => {
    send.mockResolvedValueOnce('unregistered');
    expect(await service.notify(message)).toBe(1);
    expect(devices.deleteByToken).toHaveBeenCalledTimes(1);
    expect(devices.deleteByToken).toHaveBeenCalledWith('one');
  });

  it('never throws', async () => {
    devices.listTokensForUser.mockRejectedValueOnce(new Error('db down'));
    await expect(service.notify(message)).resolves.toBe(0);
  });
});
