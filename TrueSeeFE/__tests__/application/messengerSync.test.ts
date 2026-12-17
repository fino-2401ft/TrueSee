import {
  CATCH_UP_MAX_PAGES,
  createMessengerSync,
  MESSAGES_WATERMARK_KEY,
} from '../../src/application/messengerSync';
import type { AuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import type { AuthApiResult } from '../../src/infrastructure/authApi';
import type { MessagesApi } from '../../src/infrastructure/messagesApi';
import type { ChatMessage, MessagePage } from '../../src/domain/message';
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

function message(
  id: string,
  createdAt: string,
  overrides: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    id,
    conversationId: 'c1',
    senderId: 'other',
    clientMessageId: `client-${id}`,
    kind: 'TEXT',
    body: id,
    media: [],
    createdAt,
    ...overrides,
  };
}

function page(items: ChatMessage[], nextCursor: string | null = null) {
  return { ok: true as const, data: { items, nextCursor } };
}

function setup() {
  const fake = createFakeStore();
  const net = createFakeConnectivity();
  const send = jest.fn<
    Promise<AuthApiResult<ChatMessage>>,
    Parameters<MessagesApi['send']>
  >();
  const sync = jest.fn<
    Promise<AuthApiResult<MessagePage>>,
    Parameters<MessagesApi['sync']>
  >(() => Promise.resolve(page([])));
  const messagesApi = { send, sync } as unknown as MessagesApi;
  const runner = createMessengerSync(
    authorizedFetch,
    messagesApi,
    fake.store,
    () => USER_ID,
    net.connectivity,
  );
  return { ...fake, runner, send, sync };
}

describe('createMessengerSync', () => {
  it('sends a queued message and marks the local copy sent', async () => {
    const t = setup();
    const input = { clientMessageId: 'cm1', kind: 'TEXT' as const, body: 'hi' };
    await t.store.upsertLocalMessage(USER_ID, {
      id: 'cm1',
      conversationId: 'c1',
      senderId: USER_ID,
      clientMessageId: 'cm1',
      kind: 'TEXT',
      body: 'hi',
      createdAt: '2026-06-01T00:00:00.000Z',
      payloadJson: '{}',
      syncStatus: 'sending',
    });
    t.enqueue('MESSAGE_SEND', { conversationId: 'c1', input });
    t.send.mockResolvedValue({
      ok: true,
      data: message('server-1', '2026-06-01T00:00:01.000Z', {
        senderId: USER_ID,
        clientMessageId: 'cm1',
      }),
    });

    await t.runner.flush();

    expect(t.send).toHaveBeenCalledWith('token', 'c1', input);
    expect(t.messages.get('cm1')).toMatchObject({
      id: 'server-1',
      syncStatus: 'sent',
    });
    expect(t.queue).toHaveLength(0);
  });

  it('marks the local copy failed when the server refuses the message', async () => {
    const t = setup();
    await t.store.upsertLocalMessage(USER_ID, {
      id: 'cm1',
      conversationId: 'c1',
      senderId: USER_ID,
      clientMessageId: 'cm1',
      kind: 'TEXT',
      body: 'hi',
      createdAt: '2026-06-01T00:00:00.000Z',
      payloadJson: '{}',
      syncStatus: 'sending',
    });
    t.enqueue('MESSAGE_SEND', {
      conversationId: 'c1',
      input: { clientMessageId: 'cm1', kind: 'TEXT', body: 'hi' },
    });
    t.send.mockResolvedValue({
      ok: false,
      error: { kind: 'api', status: 403, code: 'NOT_A_MEMBER' },
    });

    await t.runner.flush();

    expect(t.messages.get('cm1')?.syncStatus).toBe('failed');
    expect(t.queue[0]?.status).toBe('failed');
  });

  it('first catch-up stores the newest page and records a watermark', async () => {
    const t = setup();
    t.sync.mockResolvedValueOnce(
      page(
        [
          message('m2', '2026-06-01T10:00:02.000Z'),
          message('m1', '2026-06-01T10:00:01.000Z'),
        ],
        'older-cursor',
      ),
    );

    await t.runner.flush({ catchUp: true });

    expect(t.sync).toHaveBeenCalledTimes(1);
    expect(t.sync).toHaveBeenCalledWith('token', {
      since: undefined,
      cursor: undefined,
    });
    expect([...t.messages.keys()]).toEqual(['client-m2', 'client-m1']);
    expect(t.syncState.get(`${USER_ID}:${MESSAGES_WATERMARK_KEY}`)).toBe(
      '2026-06-01T10:00:02.000Z',
    );
  });

  it('later catch-ups ask for changes since the watermark and follow every page', async () => {
    const t = setup();
    t.syncState.set(
      `${USER_ID}:${MESSAGES_WATERMARK_KEY}`,
      '2026-06-01T10:00:00.000Z',
    );
    t.sync
      .mockResolvedValueOnce(
        page([message('m3', '2026-06-01T10:05:00.000Z')], 'cursor-2'),
      )
      .mockResolvedValueOnce(page([message('m2', '2026-06-01T10:01:00.000Z')]));

    await t.runner.flush({ catchUp: true });

    expect(t.sync.mock.calls).toEqual([
      ['token', { since: '2026-06-01T09:59:59.000Z', cursor: undefined }],
      ['token', { since: '2026-06-01T09:59:59.000Z', cursor: 'cursor-2' }],
    ]);
    expect(t.messages.size).toBe(2);
    expect(t.syncState.get(`${USER_ID}:${MESSAGES_WATERMARK_KEY}`)).toBe(
      '2026-06-01T10:05:00.000Z',
    );
  });

  it('stops after the page limit', async () => {
    const t = setup();
    t.syncState.set(
      `${USER_ID}:${MESSAGES_WATERMARK_KEY}`,
      '2026-06-01T10:00:00.000Z',
    );
    t.sync.mockImplementation((_token, opts) =>
      Promise.resolve(
        page(
          [message(`m-${opts?.cursor ?? 'first'}`, '2026-06-01T11:00:00.000Z')],
          `next-${t.sync.mock.calls.length}`,
        ),
      ),
    );

    await t.runner.flush({ catchUp: true });

    expect(t.sync).toHaveBeenCalledTimes(CATCH_UP_MAX_PAGES);
  });

  it('does not move the watermark when a page fails part-way', async () => {
    const t = setup();
    t.syncState.set(
      `${USER_ID}:${MESSAGES_WATERMARK_KEY}`,
      '2026-06-01T10:00:00.000Z',
    );
    t.sync
      .mockResolvedValueOnce(
        page([message('m3', '2026-06-01T10:05:00.000Z')], 'cursor-2'),
      )
      .mockResolvedValueOnce({ ok: false, error: { kind: 'network' } });

    await t.runner.flush({ catchUp: true });

    expect(t.messages.has('client-m3')).toBe(true);
    expect(t.syncState.get(`${USER_ID}:${MESSAGES_WATERMARK_KEY}`)).toBe(
      '2026-06-01T10:00:00.000Z',
    );
  });

  it('stores receipts on my own messages as their delivery state', async () => {
    const t = setup();
    t.sync.mockResolvedValueOnce(
      page([
        message('m1', '2026-06-01T10:00:00.000Z', {
          senderId: USER_ID,
          read: { readCount: 1, eligibleMemberCount: 1, readers: [] },
        }),
      ]),
    );

    await t.runner.flush({ catchUp: true });

    expect(t.messages.get('client-m1')?.syncStatus).toBe('read');
  });

  it('only catches up when asked', async () => {
    const t = setup();
    await t.runner.flush();
    expect(t.sync).not.toHaveBeenCalled();
  });
});

describe('createMessengerSync events', () => {
  it('reports queued messages that were sent or abandoned', async () => {
    const t = setup();
    const events: unknown[] = [];
    t.runner.subscribe((e) => events.push(e));
    t.enqueue('MESSAGE_SEND', {
      conversationId: 'c1',
      input: { clientMessageId: 'cm1', kind: 'TEXT', body: 'a' },
    });
    t.enqueue('MESSAGE_SEND', {
      conversationId: 'c1',
      input: { clientMessageId: 'cm2', kind: 'TEXT', body: 'b' },
    });
    t.send
      .mockResolvedValueOnce({
        ok: true,
        data: message('s1', '2026-06-01T00:00:01.000Z', {
          senderId: USER_ID,
          clientMessageId: 'cm1',
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        error: { kind: 'api', status: 400, code: 'BAD' },
      });

    await t.runner.flush();

    expect(events).toEqual([
      {
        kind: 'sent',
        message: expect.objectContaining({
          id: 's1',
          clientMessageId: 'cm1',
          localStatus: 'sent',
        }) as unknown,
      },
      { kind: 'failed', conversationId: 'c1', clientMessageId: 'cm2' },
    ]);
  });
});
