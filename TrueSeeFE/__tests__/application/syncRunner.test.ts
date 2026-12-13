import {
  createSyncRunner,
  SYNC_HEARTBEAT_MS,
  type SyncHandler,
} from '../../src/application/syncRunner';
import type { AuthorizedOutcome } from '../../src/infrastructure/authorizedFetch';
import type { SyncQueueItem } from '../../src/domain/syncQueue';
import { SYNC_MAX_SERVER_ATTEMPTS } from '../../src/domain/syncPolicy';
import { createFakeConnectivity, createFakeStore, USER_ID } from './syncFakes';

const NOW = Date.UTC(2026, 5, 1, 12, 0, 0);

type Reply = AuthorizedOutcome<unknown> | Error;

function setup(
  options: { online?: boolean; userId?: string | null; now?: number } = {},
) {
  const fake = createFakeStore();
  const net = createFakeConnectivity(options.online ?? true);
  const replies: Reply[] = [];
  const sent: string[] = [];
  const onSent = jest.fn(() => Promise.resolve());
  const gaveUp: Array<{ id: string; reason: string }> = [];
  let clock = options.now ?? NOW;

  const handler: SyncHandler = {
    opTypes: ['MESSAGE_SEND'],
    send(_userId, item: SyncQueueItem) {
      sent.push(item.id);
      const reply = replies.shift() ?? { kind: 'ok', data: { id: item.id } };
      return reply instanceof Error
        ? Promise.reject(reply)
        : Promise.resolve(reply);
    },
    onSent,
    onGaveUp: (_userId, item, reason) => {
      gaveUp.push({ id: item.id, reason });
      return Promise.resolve();
    },
  };
  const runner = createSyncRunner({
    store: fake.store,
    connectivity: net.connectivity,
    getUserId: () => (options.userId === undefined ? USER_ID : options.userId),
    handler,
    now: () => clock,
  });
  return {
    ...fake,
    net,
    runner,
    onSent,
    replies,
    sent,
    gaveUp,
    advance(ms: number) {
      clock += ms;
    },
  };
}

describe('createSyncRunner', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('sends queued items oldest first and removes them', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', { n: 1 });
    t.enqueue('MESSAGE_SEND', { n: 2 });

    const report = await t.runner.flush();

    expect(t.sent).toEqual(['q1', 'q2']);
    expect(t.queue).toHaveLength(0);
    expect(t.onSent).toHaveBeenCalledTimes(2);
    expect(report).toMatchObject({ sent: 2, failed: 0, deferred: 0 });
  });

  it('resends an item left in_flight when the app was killed', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {}, { status: 'in_flight', attempts: 1 });

    await t.runner.flush();

    expect(t.sent).toEqual(['q1']);
    expect(t.queue).toHaveLength(0);
  });

  it('does nothing while offline or signed out', async () => {
    const offline = setup({ online: false });
    offline.enqueue('MESSAGE_SEND', {});
    await offline.runner.flush();
    expect(offline.sent).toEqual([]);

    const signedOut = setup({ userId: null });
    signedOut.enqueue('MESSAGE_SEND', {});
    await signedOut.runner.flush();
    expect(signedOut.sent).toEqual([]);
  });

  it('leaves other op types and failed items alone', async () => {
    const t = setup();
    t.enqueue('POST_CREATE', {});
    t.enqueue('MESSAGE_SEND', {}, { status: 'failed' });

    await t.runner.flush();

    expect(t.sent).toEqual([]);
    expect(t.queue).toHaveLength(2);
  });

  it('keeps order: an unreachable server stops the pass without using an attempt', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});
    t.enqueue('MESSAGE_SEND', {});
    t.replies.push({ kind: 'offline' });

    const report = await t.runner.flush();

    expect(t.sent).toEqual(['q1']);
    expect(t.queue[0]).toMatchObject({
      status: 'pending',
      attempts: 0,
      nextAttemptAt: null,
    });
    expect(report).toMatchObject({ sent: 0, deferred: 2, nextAttemptAt: null });
  });

  it('backs off exponentially on server errors and retries when due', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});
    t.replies.push(
      { kind: 'failed', status: 503 },
      { kind: 'failed', status: 500 },
    );

    const first = await t.runner.flush();
    expect(t.queue[0]).toMatchObject({
      status: 'pending',
      attempts: 1,
      nextAttemptAt: new Date(NOW + 2_000).toISOString(),
    });
    expect(first.nextAttemptAt).toBe(NOW + 2_000);

    // Not due yet: no request.
    t.advance(1_999);
    await t.runner.flush();
    expect(t.sent).toEqual(['q1']);

    t.advance(1);
    await t.runner.flush();
    expect(t.sent).toEqual(['q1', 'q1']);
    expect(t.queue[0]).toMatchObject({
      attempts: 2,
      nextAttemptAt: new Date(NOW + 2_000 + 4_000).toISOString(),
    });

    t.advance(4_000);
    await t.runner.flush();
    expect(t.queue).toHaveLength(0);
  });

  it('gives up after the maximum number of server errors', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {}, { attempts: SYNC_MAX_SERVER_ATTEMPTS - 1 });
    t.replies.push({ kind: 'failed', status: 502 });

    const report = await t.runner.flush();

    expect(t.queue[0]).toMatchObject({
      status: 'failed',
      attempts: SYNC_MAX_SERVER_ATTEMPTS,
    });
    expect(t.gaveUp).toEqual([{ id: 'q1', reason: 'HTTP_502' }]);
    expect(report.failed).toBe(1);
  });

  it('marks a rejected request failed at once and moves on to the next item', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});
    t.enqueue('MESSAGE_SEND', {});
    t.replies.push({ kind: 'failed', status: 400, code: 'VALIDATION_ERROR' });

    await t.runner.flush();

    expect(t.gaveUp).toEqual([{ id: 'q1', reason: 'VALIDATION_ERROR' }]);
    expect(t.sent).toEqual(['q1', 'q2']);
    expect(t.queue).toEqual([
      expect.objectContaining({ id: 'q1', status: 'failed', attempts: 1 }),
    ]);
  });

  it('treats a payload that throws as a permanent failure', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});
    t.replies.push(new SyntaxError('bad json'));

    await t.runner.flush();

    expect(t.gaveUp).toEqual([{ id: 'q1', reason: 'INVALID_PAYLOAD' }]);
  });

  it('keeps items pending when the session is rejected', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});
    t.enqueue('MESSAGE_SEND', {});
    t.replies.push({ kind: 'rejected' });

    await t.runner.flush();

    expect(t.sent).toEqual(['q1']);
    expect(t.queue.map((i) => [i.status, i.attempts])).toEqual([
      ['pending', 0],
      ['pending', 0],
    ]);
  });

  it('never sends the same item twice when flushes overlap', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});

    await Promise.all([t.runner.flush(), t.runner.flush(), t.runner.flush()]);

    expect(t.sent).toEqual(['q1']);
  });

  it('picks up an item queued during a running pass', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});
    const first = t.runner.flush();
    t.enqueue('MESSAGE_SEND', {});
    void t.runner.flush();

    await first;

    expect(t.sent).toEqual(['q1', 'q2']);
  });

  it('flushes on start, on reconnect, on the heartbeat and when a retry is due', async () => {
    jest.useFakeTimers({ now: NOW });
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});
    t.replies.push({ kind: 'failed', status: 503 });

    const stop = t.runner.start();
    await jest.advanceTimersByTimeAsync(0);
    expect(t.sent).toEqual(['q1']);

    // The retry timer fires once the backoff delay has passed.
    t.advance(2_000);
    await jest.advanceTimersByTimeAsync(2_000);
    expect(t.sent).toEqual(['q1', 'q1']);
    expect(t.queue).toHaveLength(0);

    t.enqueue('MESSAGE_SEND', {});
    t.net.goOnline();
    await jest.advanceTimersByTimeAsync(0);
    expect(t.sent).toEqual(['q1', 'q1', 'q2']);

    t.enqueue('MESSAGE_SEND', {});
    await jest.advanceTimersByTimeAsync(SYNC_HEARTBEAT_MS);
    expect(t.sent).toEqual(['q1', 'q1', 'q2', 'q3']);

    stop();
    expect(t.net.listenerCount()).toBe(0);
  });

  it('keeps listening until every caller of start has stopped', () => {
    const t = setup();
    const stopA = t.runner.start();
    const stopB = t.runner.start();
    expect(t.net.listenerCount()).toBe(1);

    stopA();
    stopA();
    expect(t.net.listenerCount()).toBe(1);
    stopB();
    expect(t.net.listenerCount()).toBe(0);
  });
});
