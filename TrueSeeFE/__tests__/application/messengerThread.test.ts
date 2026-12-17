import { createMessengerThreadUseCases } from '../../src/application/messengerThread';
import type { AuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import type { AuthApiResult } from '../../src/infrastructure/authApi';
import type { ChatSocketClient } from '../../src/infrastructure/chatSocket';
import type { MessagesApi } from '../../src/infrastructure/messagesApi';
import type { SqliteMessengerStore } from '../../src/infrastructure/sqliteMessengerStore';
import type { ChatMessage } from '../../src/domain/message';
import { createFakeConnectivity, createFakeStore, USER_ID } from './syncFakes';

const authorizedFetch = (async (call) => {
  const result = await call('token');
  if (result.ok) return { kind: 'ok', data: result.data };
  if (result.error.kind !== 'api') return { kind: 'offline' };
  return {
    kind: 'failed',
    code: result.error.code,
    status: result.error.status,
  };
}) as AuthorizedFetch;

function setup(online = true) {
  const fake = createFakeStore();
  const net = createFakeConnectivity(online);
  const send = jest.fn<
    Promise<AuthApiResult<ChatMessage>>,
    Parameters<MessagesApi['send']>
  >();
  const thread = createMessengerThreadUseCases(
    authorizedFetch,
    { send } as unknown as MessagesApi,
    { subscribe: () => () => undefined } as unknown as ChatSocketClient,
    fake.store as unknown as SqliteMessengerStore,
    () => USER_ID,
    net.connectivity,
  );
  return { ...fake, thread, send };
}

function failedMessage(): ChatMessage {
  return {
    id: 'cm1',
    conversationId: 'c1',
    senderId: USER_ID,
    clientMessageId: 'cm1',
    kind: 'TEXT',
    body: 'hello',
    media: [],
    createdAt: '2026-06-01T08:00:00.000Z',
    localStatus: 'failed',
  };
}

describe('createMessengerThreadUseCases', () => {
  it('queues a text without calling the server while offline', async () => {
    const t = setup(false);

    const out = await t.thread.sendText('c1', 'hi');

    expect(out.kind).toBe('queued');
    expect(t.send).not.toHaveBeenCalled();
    expect(t.queue[0]).toMatchObject({ opType: 'MESSAGE_SEND' });
  });

  it('queues media when the request cannot reach the server', async () => {
    const t = setup();
    t.send.mockResolvedValue({ ok: false, error: { kind: 'timeout' } });

    const out = await t.thread.sendMedia('c1', {
      clientMessageId: 'cm1',
      kind: 'IMAGE',
      media: [],
    });

    expect(out.kind).toBe('queued');
    expect(t.messages.get('cm1')?.syncStatus).toBe('sending');
  });

  it('returns a refused message marked failed so it can be retried', async () => {
    const t = setup();
    t.send.mockResolvedValue({
      ok: false,
      error: { kind: 'api', status: 403, code: 'NOT_A_MEMBER' },
    });

    const out = await t.thread.sendText('c1', 'hi');

    expect(out).toMatchObject({
      kind: 'error',
      message: 'NOT_A_MEMBER',
      data: { body: 'hi', localStatus: 'failed' },
    });
    const id = out.kind === 'error' ? out.data!.clientMessageId : '';
    expect(t.messages.get(id)?.syncStatus).toBe('failed');
  });

  it('retries with the same client id and time, dropping the dead queue item', async () => {
    const t = setup();
    const message = failedMessage();
    t.enqueue(
      'MESSAGE_SEND',
      {
        conversationId: 'c1',
        input: { clientMessageId: 'cm1', kind: 'TEXT', body: 'hello' },
      },
      { status: 'failed' },
    );
    t.send.mockResolvedValue({
      ok: true,
      data: { ...message, id: 'server-1', localStatus: undefined },
    });

    const out = await t.thread.retry(message);

    expect(t.send).toHaveBeenCalledWith('token', 'c1', {
      clientMessageId: 'cm1',
      kind: 'TEXT',
      body: 'hello',
    });
    expect(out).toMatchObject({
      kind: 'ok',
      data: { id: 'server-1', localStatus: 'sent' },
    });
    expect(t.queue).toHaveLength(0);
  });

  it('queues a retry made offline', async () => {
    const t = setup(false);

    const out = await t.thread.retry(failedMessage());

    expect(out).toMatchObject({
      kind: 'queued',
      data: { createdAt: '2026-06-01T08:00:00.000Z', localStatus: 'sending' },
    });
    expect(t.queue[0]).toMatchObject({ status: 'pending' });
  });
});
