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

type RepoMocks = {
  findConversation: ReturnType<typeof jest.fn>;
  findActiveForUser: ReturnType<typeof jest.fn>;
  create: ReturnType<typeof jest.fn>;
  findById: ReturnType<typeof jest.fn>;
  updateStatus: ReturnType<typeof jest.fn>;
  listForConversation: ReturnType<typeof jest.fn>;
};

describe('CallsService', () => {
  let repository: RepoMocks;
  let config: { get: (key: string) => string | undefined };
  let service: CallsService;
  let emit: ReturnType<typeof jest.fn>;

  beforeEach(() => {
    jest.useFakeTimers();
    repository = {
      findConversation: jest.fn(),
      findActiveForUser: jest.fn(() => Promise.resolve(null)),
      create: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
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
    service = new CallsService(repository as never, config as never);
    emit = jest.fn();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('exposes 20s ring timeout and 15m token TTL constants', () => {
    expect(CALL_RING_TIMEOUT_MS).toBe(20_000);
    expect(LIVEKIT_TOKEN_TTL).toBe('15m');
  });

  it('throws CALLS_NOT_CONFIGURED when LiveKit env is missing', async () => {
    config = { get: () => undefined };
    service = new CallsService(repository as never, config as never);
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

  it('fails fast with CALL_PEER_UNAVAILABLE when peer has no socket', async () => {
    repository.findConversation.mockResolvedValue({
      id: conversationId,
      type: ConversationType.DIRECT,
      members: [
        { userId: callerId, leftAt: null },
        { userId: calleeId, leftAt: null },
      ],
    });
    const failed = baseCall({ status: CallStatus.FAILED });
    repository.create.mockResolvedValue(failed);
    repository.updateStatus.mockResolvedValue(failed);

    await expect(
      service.start(
        callerId,
        { conversationId, mediaType: 'VOICE' },
        emit,
        () => Promise.resolve(false),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.CALL_PEER_UNAVAILABLE });

    expect(emit).not.toHaveBeenCalledWith(
      'call:incoming',
      expect.anything(),
      expect.anything(),
    );
  });

  it('returns CALL_BUSY when caller already has an active call', async () => {
    repository.findConversation.mockResolvedValue({
      id: conversationId,
      type: ConversationType.DIRECT,
      members: [
        { userId: callerId, leftAt: null },
        { userId: calleeId, leftAt: null },
      ],
    });
    repository.findActiveForUser.mockResolvedValueOnce(baseCall());

    await expect(
      service.start(
        callerId,
        { conversationId, mediaType: 'VIDEO' },
        emit,
        () => Promise.resolve(true),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.CALL_BUSY });
  });

  it('marks RINGING as MISSED after 20 seconds', async () => {
    repository.findConversation.mockResolvedValue({
      id: conversationId,
      type: ConversationType.DIRECT,
      members: [
        { userId: callerId, leftAt: null },
        { userId: calleeId, leftAt: null },
      ],
    });
    const ringing = baseCall();
    repository.create.mockResolvedValue(ringing);
    repository.updateStatus.mockResolvedValue(ringing);
    repository.findById.mockResolvedValue(ringing);

    jest.spyOn(service, 'createLiveKitToken').mockResolvedValue({
      token: 'tok',
      livekitUrl: 'wss://example.livekit.cloud',
    });

    await service.start(
      callerId,
      { conversationId, mediaType: 'VIDEO' },
      emit,
      () => Promise.resolve(true),
    );

    const missed = baseCall({ status: CallStatus.MISSED, endedAt: new Date() });
    repository.findById.mockResolvedValue(ringing);
    repository.updateStatus.mockResolvedValue(missed);

    await jest.advanceTimersByTimeAsync(CALL_RING_TIMEOUT_MS);

    expect(repository.updateStatus).toHaveBeenCalledWith(
      ringing.id,
      expect.objectContaining({ status: CallStatus.MISSED }),
    );
    expect(emit).toHaveBeenCalledWith(
      'call:ended',
      callerId,
      expect.any(Object),
    );
    expect(emit).toHaveBeenCalledWith(
      'call:ended',
      calleeId,
      expect.any(Object),
    );
  });

  it('accept → CONNECTING then markConnected → CONNECTED then end → ENDED', async () => {
    const ringing = baseCall();
    const connecting = baseCall({ status: CallStatus.CONNECTING });
    const connected = baseCall({
      status: CallStatus.CONNECTED,
      startedAt: new Date(),
    });
    const ended = baseCall({
      status: CallStatus.ENDED,
      startedAt: connected.startedAt,
      endedAt: new Date(),
    });

    repository.findById
      .mockResolvedValueOnce(ringing)
      .mockResolvedValueOnce(connecting)
      .mockResolvedValueOnce(connected);
    repository.updateStatus
      .mockResolvedValueOnce(connecting)
      .mockResolvedValueOnce(connected)
      .mockResolvedValueOnce(ended);
    jest.spyOn(service, 'createLiveKitToken').mockResolvedValue({
      token: 'tok',
      livekitUrl: 'wss://example.livekit.cloud',
    });

    const accepted = await service.accept(calleeId, ringing.id, emit);
    expect(accepted.call.status).toBe(CallStatus.CONNECTING);

    const connectedDto = await service.markConnected(calleeId, ringing.id);
    expect(connectedDto.status).toBe(CallStatus.CONNECTED);

    const endedDto = await service.end(callerId, ringing.id, emit);
    expect(endedDto.status).toBe(CallStatus.ENDED);
  });

  it('reject sets REJECTED', async () => {
    const ringing = baseCall({ mediaType: CallMediaType.VOICE });
    const rejected = baseCall({
      mediaType: CallMediaType.VOICE,
      status: CallStatus.REJECTED,
      endedAt: new Date(),
    });
    repository.findById.mockResolvedValue(ringing);
    repository.updateStatus.mockResolvedValue(rejected);
    const dto = await service.reject(calleeId, ringing.id, emit);
    expect(dto.status).toBe(CallStatus.REJECTED);
    expect(emit).toHaveBeenCalledWith(
      'call:rejected',
      callerId,
      expect.any(Object),
    );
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
