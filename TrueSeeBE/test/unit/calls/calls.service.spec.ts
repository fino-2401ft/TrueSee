import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  CallMediaType,
  CallStatus,
  ConversationType,
} from '../../../src/generated/prisma/client.js';
import { AppError } from '../../../src/common/app-error.js';
import { ErrorCode } from '../../../src/common/error-codes.js';
import {
  CALL_RING_TIMEOUT_MS,
  CallsService,
  LIVEKIT_TOKEN_TTL,
} from '../../../src/calls/calls.service.js';

const callerId = '11111111-1111-4111-a111-111111111111';
const calleeId = '22222222-2222-4222-a222-222222222222';
const conversationId = '33333333-3333-4333-a333-333333333333';

interface TestUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: null;
}

function user(id: string): TestUser {
  return {
    id,
    username: id.slice(0, 8),
    displayName: `User ${id.slice(0, 4)}`,
    avatarUrl: null,
  };
}

interface TestCall {
  id: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  mediaType: CallMediaType;
  status: CallStatus;
  livekitRoomName: string;
  startedAt: Date | null;
  endedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  caller: TestUser;
  callee: TestUser;
}

function baseCall(overrides: Partial<TestCall> = {}): TestCall {
  const now = new Date();
  return {
    id: '44444444-4444-4444-a444-444444444444',
    conversationId,
    callerId,
    calleeId,
    mediaType: CallMediaType.VIDEO,
    status: CallStatus.RINGING,
    livekitRoomName: 'call_44444444-4444-4444-a444-444444444444',
    startedAt: null,
    endedAt: null,
    createdAt: now,
    updatedAt: now,
    caller: user(callerId),
    callee: user(calleeId),
    ...overrides,
  };
}

const directConversation = {
  id: conversationId,
  type: ConversationType.DIRECT,
  members: [
    { userId: callerId, leftAt: null },
    { userId: calleeId, leftAt: null },
  ],
};

const ACTIVE: CallStatus[] = [
  CallStatus.RINGING,
  CallStatus.CONNECTING,
  CallStatus.CONNECTED,
];

/** In-memory repository with the same conditional updates as the database. */
function createFakeRepository(): {
  rows: Map<string, TestCall>;
  findConversation: () => Promise<unknown>;
  findActiveForUser: (userId: string) => Promise<TestCall | null>;
  findById: (id: string) => Promise<TestCall | null>;
  create: (params: Partial<TestCall> & { id: string }) => Promise<TestCall>;
  transition: (
    id: string,
    from: CallStatus[],
    data: Partial<TestCall>,
  ) => Promise<TestCall | null>;
} {
  const rows = new Map<string, TestCall>();
  return {
    rows,
    findConversation: () => Promise.resolve(directConversation),
    findActiveForUser: (userId) =>
      Promise.resolve(
        [...rows.values()].find(
          (c) =>
            ACTIVE.includes(c.status) &&
            (c.callerId === userId || c.calleeId === userId),
        ) ?? null,
      ),
    findById: (id) => Promise.resolve(rows.get(id) ?? null),
    create: (params) => {
      const row = baseCall(params);
      rows.set(row.id, row);
      return Promise.resolve(row);
    },
    transition: (id, from, data) => {
      const row = rows.get(id);
      if (!row || !from.includes(row.status)) return Promise.resolve(null);
      const next = { ...row, ...data, updatedAt: new Date() };
      rows.set(id, next);
      return Promise.resolve(next);
    },
  };
}

type RepoMocks = {
  findConversation: ReturnType<typeof jest.fn>;
  findActiveForUser: ReturnType<typeof jest.fn>;
  create: ReturnType<typeof jest.fn>;
  findById: ReturnType<typeof jest.fn>;
  transition: ReturnType<typeof jest.fn>;
  listForConversation: ReturnType<typeof jest.fn>;
};

describe('CallsService', () => {
  let repository: RepoMocks;
  let config: { get: (key: string) => string | undefined };
  let service: CallsService;
  let emit: ReturnType<typeof jest.fn>;
  let push: { notify: ReturnType<typeof jest.fn> };
  let rooms: { isEmpty: ReturnType<typeof jest.fn>; close: jest.Mock };

  beforeEach(() => {
    jest.useFakeTimers();
    emit = jest.fn();
    push = { notify: jest.fn(() => Promise.resolve(0)) };
    rooms = {
      isEmpty: jest.fn(() => Promise.resolve(false)),
      close: jest.fn(() => Promise.resolve()),
    };
    repository = {
      findConversation: jest.fn(),
      findActiveForUser: jest.fn(() => Promise.resolve(null)),
      create: jest.fn(),
      findById: jest.fn(),
      transition: jest.fn(),
      listForConversation: jest.fn(),
    };
    config = {
      get: (key: string) => {
        const map: Record<string, string> = {
          LIVEKIT_URL: 'wss://example.livekit.cloud',
          LIVEKIT_API_KEY: 'key',
          LIVEKIT_API_SECRET: 'secret',
        };
        return map[key];
      },
    };
    service = new CallsService(
      repository as never,
      config as never,
      rooms as never,
      push as never,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('exposes 40s ring timeout and 15m token TTL constants', () => {
    expect(CALL_RING_TIMEOUT_MS).toBe(40_000);
    expect(LIVEKIT_TOKEN_TTL).toBe('15m');
  });

  it('throws CALLS_NOT_CONFIGURED when LiveKit env is missing', async () => {
    config = { get: () => undefined };
    service = new CallsService(
      repository as never,
      config as never,
      rooms as never,
      push as never,
    );
    await expect(
      service.start(
        callerId,
        { conversationId, mediaType: 'VIDEO' },
        emit,
        () => Promise.resolve(true),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.CALLS_NOT_CONFIGURED });
  });

  it('rejects non-DIRECT conversations', async () => {
    repository.findConversation.mockResolvedValue({
      id: conversationId,
      type: ConversationType.GROUP,
      members: [
        { userId: callerId, leftAt: null },
        { userId: calleeId, leftAt: null },
      ],
    });
    await expect(
      service.start(
        callerId,
        { conversationId, mediaType: 'VIDEO' },
        emit,
        () => Promise.resolve(true),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.CALL_NOT_DIRECT });
  });

  describe('lifecycle', () => {
    let repo: ReturnType<typeof createFakeRepository>;
    const online = (): Promise<boolean> => Promise.resolve(true);
    const offline = (): Promise<boolean> => Promise.resolve(false);
    const video = { conversationId, mediaType: 'VIDEO' as const };

    beforeEach(() => {
      repo = createFakeRepository();
      service = new CallsService(
        repo as never,
        config as never,
        rooms as never,
        push as never,
      );
    });

    async function startCall(): Promise<string> {
      const { call } = await service.start(callerId, video, emit, online);
      return call.id;
    }

    it('rings the callee and gives the caller a token', async () => {
      const result = await service.start(callerId, video, emit, online);
      expect(result.call.status).toBe(CallStatus.RINGING);
      expect(result.call.livekitRoomName).toBe(`call_${result.call.id}`);
      expect(result.token).not.toBe('');
      expect(emit).toHaveBeenCalledWith(
        'call:incoming',
        calleeId,
        expect.objectContaining({ id: result.call.id }),
      );
    });

    it('can still be answered when the caller joins the room first', async () => {
      const id = await startCall();
      await expect(service.markConnected(callerId, id)).rejects.toMatchObject({
        code: ErrorCode.CALL_INVALID_STATE,
      });

      const accepted = await service.accept(calleeId, id, emit);
      expect(accepted.call.status).toBe(CallStatus.CONNECTING);
      for (const userId of [callerId, calleeId]) {
        expect(emit).toHaveBeenCalledWith(
          'call:accepted',
          userId,
          expect.objectContaining({ id }),
        );
      }

      const first = await service.markConnected(callerId, id);
      expect(first.status).toBe(CallStatus.CONNECTED);
      const second = await service.markConnected(calleeId, id);
      expect(second.startedAt).toBe(first.startedAt);

      const ended = await service.end(callerId, id, emit);
      expect(ended.status).toBe(CallStatus.ENDED);
      expect(rooms.close).toHaveBeenCalledWith(`call_${id}`);
    });

    it('marks an unanswered call MISSED after the ring timeout', async () => {
      const id = await startCall();
      await jest.advanceTimersByTimeAsync(CALL_RING_TIMEOUT_MS);
      expect(repo.rows.get(id)?.status).toBe(CallStatus.MISSED);
      for (const userId of [callerId, calleeId]) {
        expect(emit).toHaveBeenCalledWith(
          'call:ended',
          userId,
          expect.objectContaining({ id, status: CallStatus.MISSED }),
        );
      }
      await expect(service.accept(calleeId, id, emit)).rejects.toMatchObject({
        code: ErrorCode.CALL_INVALID_STATE,
      });
    });

    it('does not miss a call that was answered in time', async () => {
      const id = await startCall();
      await service.accept(calleeId, id, emit);
      await jest.advanceTimersByTimeAsync(CALL_RING_TIMEOUT_MS);
      expect(repo.rows.get(id)?.status).toBe(CallStatus.CONNECTING);
    });

    it('reject sets REJECTED and tells the caller', async () => {
      const id = await startCall();
      const dto = await service.reject(calleeId, id, emit);
      expect(dto.status).toBe(CallStatus.REJECTED);
      expect(emit).toHaveBeenCalledWith(
        'call:rejected',
        callerId,
        expect.objectContaining({ id }),
      );
    });

    it('cancelling while ringing ends as FAILED and is idempotent', async () => {
      const id = await startCall();
      const dto = await service.end(callerId, id, emit);
      expect(dto.status).toBe(CallStatus.FAILED);
      emit.mockClear();
      expect((await service.end(calleeId, id, emit)).status).toBe(
        CallStatus.FAILED,
      );
      expect(emit).not.toHaveBeenCalled();
    });

    it('fails at once and keeps history when the peer is offline', async () => {
      await expect(
        service.start(callerId, video, emit, offline),
      ).rejects.toMatchObject({ code: ErrorCode.CALL_PEER_UNAVAILABLE });
      expect(emit).not.toHaveBeenCalledWith(
        'call:incoming',
        expect.anything(),
        expect.anything(),
      );
      const [row] = [...repo.rows.values()];
      expect(row?.status).toBe(CallStatus.FAILED);
      expect(row?.endedAt).toBeInstanceOf(Date);
    });

    it('rings a phone whose app is closed when the push was sent', async () => {
      push.notify.mockReturnValue(Promise.resolve(1));
      const { call } = await service.start(callerId, video, emit, offline);
      expect(call.status).toBe(CallStatus.RINGING);
      expect(push.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'CALL',
          recipientId: calleeId,
          callId: call.id,
          callerName: 'User 1111',
        }),
      );
      const accepted = await service.accept(calleeId, call.id, emit);
      expect(accepted.call.status).toBe(CallStatus.CONNECTING);
    });

    function pushedKinds(): string[] {
      return push.notify.mock.calls.map(
        ([payload]) => (payload as { kind: string }).kind,
      );
    }

    it('tells the phone about a missed and about a cancelled call', async () => {
      await startCall();
      await jest.advanceTimersByTimeAsync(CALL_RING_TIMEOUT_MS);
      expect(pushedKinds()).toEqual(['CALL', 'CALL_MISSED']);

      push.notify.mockClear();
      await service.end(callerId, await startCall(), emit);
      expect(pushedKinds()).toEqual(['CALL', 'CALL_MISSED']);
    });

    it('leaves no missed call after an answered or declined one', async () => {
      const answered = await startCall();
      await service.accept(calleeId, answered, emit);
      await service.end(callerId, answered, emit);
      await service.reject(calleeId, await startCall(), emit);
      expect(pushedKinds()).toEqual(['CALL', 'CALL']);
    });

    it('stops the ringing phone when the browser answers or declines', async () => {
      const answered = await startCall();
      await service.accept(calleeId, answered, emit, 'WEB');
      expect(pushedKinds()).toEqual(['CALL', 'CALL_TAKEN']);
      await service.end(callerId, answered, emit);

      push.notify.mockClear();
      await service.reject(calleeId, await startCall(), emit, 'WEB');
      expect(pushedKinds()).toEqual(['CALL', 'CALL_TAKEN']);
    });

    it('declines with the pushed token, once, and with no other token', async () => {
      const id = await startCall();
      const { declineToken } = push.notify.mock.calls[0]?.[0] as {
        declineToken: string;
      };
      const notFound = { code: ErrorCode.CALL_NOT_FOUND };
      await expect(
        service.declineWithToken(id, 'x'.repeat(declineToken.length), emit),
      ).rejects.toMatchObject(notFound);
      await expect(
        service.declineWithToken(id, '', emit),
      ).rejects.toMatchObject(notFound);
      expect(repo.rows.get(id)?.status).toBe(CallStatus.RINGING);

      await service.declineWithToken(id, declineToken, emit);
      expect(repo.rows.get(id)?.status).toBe(CallStatus.REJECTED);
      await expect(
        service.declineWithToken(id, declineToken, emit),
      ).rejects.toMatchObject(notFound);
    });

    it('blocks a second call from a busy caller without a history row', async () => {
      await startCall();
      await expect(
        service.start(callerId, video, emit, online),
      ).rejects.toMatchObject({ code: ErrorCode.CALL_BUSY });
      expect(repo.rows.size).toBe(1);
    });

    it('records FAILED for a call to a busy peer and keeps their call', async () => {
      const other = '55555555-5555-4555-a555-555555555555';
      const busyId = '66666666-6666-4666-a666-666666666666';
      await repo.create({
        id: busyId,
        callerId: other,
        calleeId,
        status: CallStatus.CONNECTED,
      });
      await expect(
        service.start(callerId, video, emit, online),
      ).rejects.toMatchObject({ code: ErrorCode.CALL_BUSY });
      expect(repo.rows.get(busyId)?.status).toBe(CallStatus.CONNECTED);
      const mine = [...repo.rows.values()].find((c) => c.callerId === callerId);
      expect(mine?.status).toBe(CallStatus.FAILED);
    });

    const stale = '77777777-7777-4777-a777-777777777777';
    const longAgo = new Date(Date.now() - 3_600_000);

    it.each([
      [CallStatus.RINGING, CallStatus.MISSED],
      [CallStatus.CONNECTING, CallStatus.FAILED],
      [CallStatus.CONNECTED, CallStatus.ENDED],
    ])('closes a leftover %s call as %s', async (status, closedAs) => {
      rooms.isEmpty.mockReturnValue(Promise.resolve(true));
      await repo.create({ id: stale, status, updatedAt: longAgo });
      await startCall();
      expect(repo.rows.get(stale)?.status).toBe(closedAs);
    });

    it('keeps a long call whose room still has people in it', async () => {
      await repo.create({
        id: stale,
        status: CallStatus.CONNECTED,
        updatedAt: longAgo,
      });
      await expect(startCall()).rejects.toMatchObject({
        code: ErrorCode.CALL_BUSY,
      });
      expect(repo.rows.get(stale)?.status).toBe(CallStatus.CONNECTED);
    });

    it('gives the callee no token before they answer', async () => {
      const id = await startCall();
      await expect(service.getToken(calleeId, id)).rejects.toMatchObject({
        code: ErrorCode.CALL_INVALID_STATE,
      });
      await expect(service.getToken(callerId, id)).resolves.toBeDefined();
      await service.accept(calleeId, id, emit);
      await expect(service.getToken(calleeId, id)).resolves.toBeDefined();
    });
  });

  it('list requires membership and scopes by conversationId', async () => {
    repository.findConversation.mockResolvedValue({
      id: conversationId,
      type: ConversationType.DIRECT,
      members: [{ userId: callerId, leftAt: null }],
    });
    const row = baseCall({ mediaType: CallMediaType.VOICE });
    repository.listForConversation.mockResolvedValue([row]);

    const page = await service.list(callerId, {
      conversationId,
      limit: 20,
    });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.mediaType).toBe(CallMediaType.VOICE);
    expect(repository.listForConversation).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId }),
    );
  });

  it('list throws when conversationId member missing', async () => {
    repository.findConversation.mockResolvedValue({
      id: conversationId,
      type: ConversationType.DIRECT,
      members: [{ userId: calleeId, leftAt: null }],
    });
    await expect(
      service.list(callerId, { conversationId, limit: 20 }),
    ).rejects.toBeInstanceOf(AppError);
    await expect(
      service.list(callerId, { conversationId, limit: 20 }),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_CONVERSATION_MEMBER });
  });
});
