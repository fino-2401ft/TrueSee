import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { AccessToken } from 'livekit-server-sdk';
import {
  CallStatus,
  ConversationType,
  type Call,
  type CallMediaType,
  type SessionClientType,
} from '../generated/prisma/client.js';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { AppConfigService } from '../config/config.module.js';
import { PushService } from '../notifications/push.service.js';
import type { CallDto, CallPageDto, CallTokenDto } from './calls.dto.js';
import { CallRooms } from './call-rooms.js';
import {
  ACTIVE_STATUSES,
  CallsRepository,
  type CallWithUsers,
} from './calls.repository.js';
import type { CallListQueryInput, StartCallInput } from './calls.schemas.js';

/**
 * Ring timeout (FR-003). Long enough for a push to wake a phone whose app is
 * closed, and for the app to start before the call is answered.
 */
export const CALL_RING_TIMEOUT_MS = 40_000;

/** A RINGING row older than this lost its timer (e.g. the server restarted). */
const RINGING_STALE_MS = CALL_RING_TIMEOUT_MS + 5_000;

/** Time both sides get to join the room before an empty one counts as stale. */
const EMPTY_ROOM_STALE_MS = 30_000;

/** Short-lived LiveKit JWT TTL (research Decision 4). */
export const LIVEKIT_TOKEN_TTL = '15m';

function toPublicUser(user: {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}): {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
} {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  };
}

@Injectable()
export class CallsService {
  private readonly logger = new Logger(CallsService.name);
  private readonly ringTimeouts = new Map<string, NodeJS.Timeout>();
  /** One-time tokens for the Decline button, only while the call rings. */
  private readonly declineTokens = new Map<string, string>();

  constructor(
    private readonly repository: CallsRepository,
    private readonly config: AppConfigService,
    private readonly rooms: CallRooms,
    private readonly push: PushService,
  ) {}

  private requireLiveKit(): { url: string; apiKey: string; apiSecret: string } {
    const url = this.config.get('LIVEKIT_URL');
    const apiKey = this.config.get('LIVEKIT_API_KEY');
    const apiSecret = this.config.get('LIVEKIT_API_SECRET');
    if (!url || !apiKey || !apiSecret) {
      throw new AppError(
        ErrorCode.CALLS_NOT_CONFIGURED,
        HttpStatus.SERVICE_UNAVAILABLE,
        'LiveKit is not configured on this server',
      );
    }
    return { url, apiKey, apiSecret };
  }

  toDto(call: CallWithUsers): CallDto {
    return {
      id: call.id,
      conversationId: call.conversationId,
      callerId: call.callerId,
      calleeId: call.calleeId,
      mediaType: call.mediaType,
      status: call.status,
      livekitRoomName: call.livekitRoomName,
      startedAt: call.startedAt?.toISOString() ?? null,
      endedAt: call.endedAt?.toISOString() ?? null,
      createdAt: call.createdAt.toISOString(),
      caller: toPublicUser(call.caller),
      callee: toPublicUser(call.callee),
    };
  }

  async createLiveKitToken(
    call: CallWithUsers,
    userId: string,
  ): Promise<{ token: string; livekitUrl: string }> {
    const { url, apiKey, apiSecret } = this.requireLiveKit();
    const at = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      name:
        userId === call.callerId
          ? call.caller.displayName || call.caller.username || userId
          : call.callee.displayName || call.callee.username || userId,
      ttl: LIVEKIT_TOKEN_TTL,
    });
    at.addGrant({
      roomJoin: true,
      room: call.livekitRoomName,
      canPublish: true,
      canSubscribe: true,
    });
    const token = await at.toJwt();
    return { token, livekitUrl: url };
  }

  private clearRingTimeout(callId: string): void {
    this.declineTokens.delete(callId);
    const t = this.ringTimeouts.get(callId);
    if (t) {
      clearTimeout(t);
      this.ringTimeouts.delete(callId);
    }
  }

  private scheduleMissed(
    callId: string,
    onMissed: (call: CallWithUsers) => void,
  ): void {
    const timeout = setTimeout(() => {
      this.clearRingTimeout(callId);
      void this.repository
        .transition(callId, [CallStatus.RINGING], {
          status: CallStatus.MISSED,
          endedAt: new Date(),
        })
        .then((missed) => {
          if (!missed) return;
          onMissed(missed);
          void this.rooms.close(missed.livekitRoomName);
        })
        .catch((err: unknown) => {
          this.logger.error({ err, callId }, 'Could not mark call as missed');
        });
    }, CALL_RING_TIMEOUT_MS);
    this.ringTimeouts.set(callId, timeout);
  }

  /**
   * The user's active call, if it is really still going on. Rows left active
   * by a server restart or a killed app are closed here; otherwise both users
   * would stay busy forever.
   */
  private async findLiveCall(userId: string): Promise<Call | null> {
    const call = await this.repository.findActiveForUser(userId);
    if (!call) return null;
    const ageMs = Date.now() - call.updatedAt.getTime();
    if (call.status === CallStatus.RINGING) {
      if (ageMs < RINGING_STALE_MS) return call;
    } else if (
      ageMs < EMPTY_ROOM_STALE_MS ||
      !(await this.rooms.isEmpty(call.livekitRoomName))
    ) {
      return call;
    }
    await this.repository.transition(call.id, [call.status], {
      status:
        call.status === CallStatus.RINGING
          ? CallStatus.MISSED
          : call.status === CallStatus.CONNECTING
            ? CallStatus.FAILED
            : CallStatus.ENDED,
      endedAt: new Date(),
    });
    return this.findLiveCall(userId);
  }

  /** Keeps a call that never rang in the history of both users. */
  private async recordFailed(params: {
    conversationId: string;
    callerId: string;
    calleeId: string;
    mediaType: CallMediaType;
  }): Promise<CallWithUsers> {
    const id = randomUUID();
    return this.repository.create({
      ...params,
      id,
      livekitRoomName: `call_${id}`,
      status: CallStatus.FAILED,
      endedAt: new Date(),
    });
  }

  private pushDetails(call: CallWithUsers): {
    recipientId: string;
    actorId: string;
    callId: string;
    conversationId: string;
    mediaType: CallMediaType;
    callerName: string;
  } {
    return {
      recipientId: call.calleeId,
      actorId: call.callerId,
      callId: call.id,
      conversationId: call.conversationId,
      mediaType: call.mediaType,
      callerName:
        call.caller.displayName?.trim() || call.caller.username || 'Someone',
    };
  }

  /**
   * Stops the ringing on the callee's phone after an answer in the browser. A
   * closed app gets no socket event; the phone that answers stops by itself.
   */
  private stopRingingPhone(
    call: CallWithUsers,
    answeredOn: SessionClientType,
  ): void {
    if (answeredOn !== 'WEB') return;
    void this.push.notify({ kind: 'CALL_TAKEN', ...this.pushDetails(call) });
  }

  /** Stops the ringing on the callee's phone and leaves a missed call there. */
  private pushMissed(call: CallWithUsers): void {
    void this.push.notify({ kind: 'CALL_MISSED', ...this.pushDetails(call) });
  }

  async start(
    callerId: string,
    input: StartCallInput,
    emit: (event: string, userId: string, payload: unknown) => void,
    isPeerConnected: (userId: string) => Promise<boolean>,
  ): Promise<CallTokenDto> {
    this.requireLiveKit();
    const conversation = await this.repository.findConversation(
      input.conversationId,
    );
    if (!conversation) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Conversation not found',
      );
    }
    if (conversation.type !== ConversationType.DIRECT) {
      throw new AppError(
        ErrorCode.CALL_NOT_DIRECT,
        HttpStatus.BAD_REQUEST,
        'Calls are only allowed in direct chats',
      );
    }
    const activeMembers = conversation.members.filter((m) => m.leftAt === null);
    const membership = activeMembers.find((m) => m.userId === callerId);
    if (!membership) {
      throw new AppError(
        ErrorCode.NOT_CONVERSATION_MEMBER,
        HttpStatus.FORBIDDEN,
        'Not a conversation member',
      );
    }
    const peer = activeMembers.find((m) => m.userId !== callerId);
    if (!peer) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Peer not found',
      );
    }

    if (await this.findLiveCall(callerId)) {
      throw new AppError(
        ErrorCode.CALL_BUSY,
        HttpStatus.CONFLICT,
        'You already have an active call',
      );
    }
    const details = {
      conversationId: conversation.id,
      callerId,
      calleeId: peer.userId,
      mediaType: input.mediaType,
    };
    if (await this.findLiveCall(peer.userId)) {
      const failed = await this.recordFailed(details);
      emit('call:ended', callerId, this.toDto(failed));
      emit('call:ended', peer.userId, this.toDto(failed));
      this.pushMissed(failed);
      throw new AppError(
        ErrorCode.CALL_BUSY,
        HttpStatus.CONFLICT,
        'Peer is busy on another call',
      );
    }
    const id = randomUUID();
    const call = await this.repository.create({
      ...details,
      id,
      livekitRoomName: `call_${id}`,
    });

    const dto = this.toDto(call);
    const declineToken = randomBytes(24).toString('base64url');
    this.declineTokens.set(call.id, declineToken);
    this.scheduleMissed(call.id, (missed) => {
      emit('call:ended', missed.callerId, this.toDto(missed));
      emit('call:ended', missed.calleeId, this.toDto(missed));
      this.pushMissed(missed);
    });

    // Always pushed: a socket can stay open while the app is in the background.
    const pushed = this.push.notify({
      kind: 'CALL',
      ...this.pushDetails(call),
      declineToken,
    });
    if (await isPeerConnected(peer.userId)) {
      emit('call:incoming', peer.userId, dto);
    } else if ((await pushed) === 0) {
      this.clearRingTimeout(call.id);
      const failed = await this.repository.transition(
        call.id,
        [CallStatus.RINGING],
        { status: CallStatus.FAILED, endedAt: new Date() },
      );
      if (failed) emit('call:ended', callerId, this.toDto(failed));
      throw new AppError(
        ErrorCode.CALL_PEER_UNAVAILABLE,
        HttpStatus.UNPROCESSABLE_ENTITY,
        'Peer is unavailable',
      );
    }

    const tokens = await this.createLiveKitToken(call, callerId);
    return { call: dto, token: tokens.token, livekitUrl: tokens.livekitUrl };
  }

  async accept(
    userId: string,
    callId: string,
    emit: (event: string, userId: string, payload: unknown) => void,
    answeredOn: SessionClientType = 'MOBILE',
  ): Promise<CallTokenDto> {
    this.requireLiveKit();
    const call = await this.repository.findById(callId);
    if (!call) {
      throw new AppError(
        ErrorCode.CALL_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Call not found',
      );
    }
    if (call.calleeId !== userId) {
      throw new AppError(
        ErrorCode.CALL_FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only callee can accept',
      );
    }
    const updated = await this.repository.transition(
      callId,
      [CallStatus.RINGING],
      { status: CallStatus.CONNECTING },
    );
    if (!updated) {
      throw new AppError(
        ErrorCode.CALL_INVALID_STATE,
        HttpStatus.BAD_REQUEST,
        'Call is not ringing',
      );
    }
    this.clearRingTimeout(callId);
    const dto = this.toDto(updated);
    emit('call:accepted', call.callerId, dto);
    emit('call:accepted', call.calleeId, dto);
    this.stopRingingPhone(updated, answeredOn);
    const tokens = await this.createLiveKitToken(updated, userId);
    return { call: dto, token: tokens.token, livekitUrl: tokens.livekitUrl };
  }

  async reject(
    userId: string,
    callId: string,
    emit: (event: string, userId: string, payload: unknown) => void,
    answeredOn: SessionClientType = 'MOBILE',
  ): Promise<CallDto> {
    const call = await this.repository.findById(callId);
    if (!call) {
      throw new AppError(
        ErrorCode.CALL_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Call not found',
      );
    }
    if (call.calleeId !== userId) {
      throw new AppError(
        ErrorCode.CALL_FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only callee can reject',
      );
    }
    const updated = await this.repository.transition(
      callId,
      [CallStatus.RINGING],
      { status: CallStatus.REJECTED, endedAt: new Date() },
    );
    if (!updated) {
      throw new AppError(
        ErrorCode.CALL_INVALID_STATE,
        HttpStatus.BAD_REQUEST,
        'Call is not ringing',
      );
    }
    this.clearRingTimeout(callId);
    const dto = this.toDto(updated);
    emit('call:rejected', call.callerId, dto);
    emit('call:rejected', call.calleeId, dto);
    this.stopRingingPhone(updated, answeredOn);
    void this.rooms.close(updated.livekitRoomName);
    return dto;
  }

  /** Decline button of the notification, which has no session at hand. */
  async declineWithToken(
    callId: string,
    token: string,
    emit: (event: string, userId: string, payload: unknown) => void,
  ): Promise<void> {
    const expected = this.declineTokens.get(callId);
    const call = expected ? await this.repository.findById(callId) : null;
    const given = Buffer.from(token);
    const wanted = Buffer.from(expected ?? '');
    if (
      !call ||
      given.length !== wanted.length ||
      !timingSafeEqual(given, wanted)
    ) {
      throw new AppError(
        ErrorCode.CALL_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Call not found',
      );
    }
    await this.reject(call.calleeId, callId, emit);
  }

  async end(
    userId: string,
    callId: string,
    emit: (event: string, userId: string, payload: unknown) => void,
  ): Promise<CallDto> {
    const call = await this.repository.findById(callId);
    if (!call) {
      throw new AppError(
        ErrorCode.CALL_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Call not found',
      );
    }
    if (call.callerId !== userId && call.calleeId !== userId) {
      throw new AppError(
        ErrorCode.CALL_FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Not a call participant',
      );
    }
    const endedAt = new Date();
    // Two conditional updates, so an accept that lands in between is not lost.
    const updated =
      (await this.repository.transition(callId, [CallStatus.RINGING], {
        status: CallStatus.FAILED,
        endedAt,
      })) ??
      (await this.repository.transition(
        callId,
        [CallStatus.CONNECTING, CallStatus.CONNECTED],
        { status: CallStatus.ENDED, endedAt },
      ));
    if (!updated) {
      return this.toDto((await this.repository.findById(callId)) ?? call);
    }
    this.clearRingTimeout(callId);
    const dto = this.toDto(updated);
    emit('call:ended', call.callerId, dto);
    emit('call:ended', call.calleeId, dto);
    if (updated.status === CallStatus.FAILED) this.pushMissed(updated);
    void this.rooms.close(updated.livekitRoomName);
    return dto;
  }

  async markConnected(userId: string, callId: string): Promise<CallDto> {
    const call = await this.repository.findById(callId);
    if (!call) {
      throw new AppError(
        ErrorCode.CALL_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Call not found',
      );
    }
    if (call.callerId !== userId && call.calleeId !== userId) {
      throw new AppError(
        ErrorCode.CALL_FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Not a call participant',
      );
    }
    // Not from RINGING: the caller waits in the room before the callee answers.
    const updated = await this.repository.transition(
      callId,
      [CallStatus.CONNECTING],
      { status: CallStatus.CONNECTED, startedAt: new Date() },
    );
    if (updated) return this.toDto(updated);
    const current = await this.repository.findById(callId);
    if (current?.status === CallStatus.CONNECTED) return this.toDto(current);
    throw new AppError(
      ErrorCode.CALL_INVALID_STATE,
      HttpStatus.BAD_REQUEST,
      'Call cannot connect from this state',
    );
  }

  async getToken(userId: string, callId: string): Promise<CallTokenDto> {
    const call = await this.repository.findById(callId);
    if (!call) {
      throw new AppError(
        ErrorCode.CALL_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Call not found',
      );
    }
    if (call.callerId !== userId && call.calleeId !== userId) {
      throw new AppError(
        ErrorCode.CALL_FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Not a call participant',
      );
    }
    // Before answering, the callee must not be able to listen to the caller.
    const unanswered =
      call.status === CallStatus.RINGING && call.calleeId === userId;
    if (!ACTIVE_STATUSES.includes(call.status) || unanswered) {
      throw new AppError(
        ErrorCode.CALL_INVALID_STATE,
        HttpStatus.BAD_REQUEST,
        'Call is not active',
      );
    }
    const tokens = await this.createLiveKitToken(call, userId);
    return {
      call: this.toDto(call),
      token: tokens.token,
      livekitUrl: tokens.livekitUrl,
    };
  }

  async list(userId: string, query: CallListQueryInput): Promise<CallPageDto> {
    const conversation = await this.repository.findConversation(
      query.conversationId,
    );
    if (!conversation) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Conversation not found',
      );
    }
    const member = conversation.members.find(
      (m) => m.userId === userId && m.leftAt === null,
    );
    if (!member) {
      throw new AppError(
        ErrorCode.NOT_CONVERSATION_MEMBER,
        HttpStatus.FORBIDDEN,
        'Not a conversation member',
      );
    }

    let cursorCreatedAt: Date | undefined;
    let cursorId: string | undefined;
    if (query.cursor) {
      const [ts, id] = query.cursor.split('|');
      if (ts && id) {
        cursorCreatedAt = new Date(ts);
        cursorId = id;
      }
    }
    const rows = await this.repository.listForConversation({
      conversationId: query.conversationId,
      limitPlusOne: query.limit + 1,
      cursorCreatedAt,
      cursorId,
    });
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((c) => this.toDto(c)),
      nextCursor:
        rows.length > query.limit && last
          ? `${last.createdAt.toISOString()}|${last.id}`
          : null,
    };
  }
}
