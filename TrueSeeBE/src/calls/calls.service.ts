import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AccessToken } from 'livekit-server-sdk';
import { CallStatus, ConversationType } from '../generated/prisma/client.js';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { AppConfigService } from '../config/config.module.js';
import type { CallDto, CallPageDto, CallTokenDto } from './calls.dto.js';
import { CallsRepository, type CallWithUsers } from './calls.repository.js';
import type { CallListQueryInput, StartCallInput } from './calls.schemas.js';

/** Clarified ring timeout (FR-003). */
export const CALL_RING_TIMEOUT_MS = 20_000;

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
  private readonly ringTimeouts = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly repository: CallsRepository,
    private readonly config: AppConfigService,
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
    this.clearRingTimeout(callId);
    const timeout = setTimeout(() => {
      void (async () => {
        const call = await this.repository.findById(callId);
        if (!call || call.status !== CallStatus.RINGING) return;
        const updated = await this.repository.updateStatus(callId, {
          status: CallStatus.MISSED,
          endedAt: new Date(),
        });
        onMissed(updated);
      })();
    }, CALL_RING_TIMEOUT_MS);
    this.ringTimeouts.set(callId, timeout);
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

    const callerBusy = await this.repository.findActiveForUser(callerId);
    if (callerBusy) {
      throw new AppError(
        ErrorCode.CALL_BUSY,
        HttpStatus.CONFLICT,
        'You already have an active call',
      );
    }
    const calleeBusy = await this.repository.findActiveForUser(peer.userId);
    if (calleeBusy) {
      throw new AppError(
        ErrorCode.CALL_BUSY,
        HttpStatus.CONFLICT,
        'Peer is busy on another call',
      );
    }

    const peerOnline = await isPeerConnected(peer.userId);
    if (!peerOnline) {
      const failedRoom = `call_fail_${randomUUID()}`;
      const failed = await this.repository.create({
        conversationId: conversation.id,
        callerId,
        calleeId: peer.userId,
        mediaType: input.mediaType,
        livekitRoomName: failedRoom,
        status: CallStatus.FAILED,
      });
      await this.repository.updateStatus(failed.id, {
        status: CallStatus.FAILED,
        endedAt: new Date(),
        livekitRoomName: `call_${failed.id}`,
      });
      throw new AppError(
        ErrorCode.CALL_PEER_UNAVAILABLE,
        HttpStatus.UNPROCESSABLE_ENTITY,
        'Peer is unavailable',
      );
    }

    const pendingRoom = `pending_${randomUUID()}`;
    const call = await this.repository.create({
      conversationId: conversation.id,
      callerId,
      calleeId: peer.userId,
      mediaType: input.mediaType,
      livekitRoomName: pendingRoom,
    });
    const withRoom = await this.repository.updateStatus(call.id, {
      status: CallStatus.RINGING,
      livekitRoomName: `call_${call.id}`,
    });

    const dto = this.toDto(withRoom);
    emit('call:incoming', peer.userId, dto);
    this.scheduleMissed(withRoom.id, (missed) => {
      emit('call:ended', missed.callerId, this.toDto(missed));
      emit('call:ended', missed.calleeId, this.toDto(missed));
    });

    const tokens = await this.createLiveKitToken(withRoom, callerId);
    return { call: dto, token: tokens.token, livekitUrl: tokens.livekitUrl };
  }

  async accept(
    userId: string,
    callId: string,
    emit: (event: string, userId: string, payload: unknown) => void,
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
    if (call.status !== CallStatus.RINGING) {
      throw new AppError(
        ErrorCode.CALL_INVALID_STATE,
        HttpStatus.BAD_REQUEST,
        'Call is not ringing',
      );
    }
    this.clearRingTimeout(callId);
    const updated = await this.repository.updateStatus(callId, {
      status: CallStatus.CONNECTING,
    });
    const dto = this.toDto(updated);
    emit('call:accepted', call.callerId, dto);
    emit('call:accepted', call.calleeId, dto);
    const tokens = await this.createLiveKitToken(updated, userId);
    return { call: dto, token: tokens.token, livekitUrl: tokens.livekitUrl };
  }

  async reject(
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
    if (call.calleeId !== userId) {
      throw new AppError(
        ErrorCode.CALL_FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only callee can reject',
      );
    }
    if (call.status !== CallStatus.RINGING) {
      throw new AppError(
        ErrorCode.CALL_INVALID_STATE,
        HttpStatus.BAD_REQUEST,
        'Call is not ringing',
      );
    }
    this.clearRingTimeout(callId);
    const updated = await this.repository.updateStatus(callId, {
      status: CallStatus.REJECTED,
      endedAt: new Date(),
    });
    const dto = this.toDto(updated);
    emit('call:rejected', call.callerId, dto);
    emit('call:rejected', call.calleeId, dto);
    return dto;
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
    if (
      call.status === CallStatus.ENDED ||
      call.status === CallStatus.REJECTED ||
      call.status === CallStatus.MISSED ||
      call.status === CallStatus.FAILED
    ) {
      return this.toDto(call);
    }
    this.clearRingTimeout(callId);
    const wasConnected =
      call.status === CallStatus.CONNECTED ||
      call.status === CallStatus.CONNECTING;
    const updated = await this.repository.updateStatus(callId, {
      status: wasConnected ? CallStatus.ENDED : CallStatus.FAILED,
      endedAt: new Date(),
      startedAt: call.startedAt,
    });
    const dto = this.toDto(updated);
    emit('call:ended', call.callerId, dto);
    emit('call:ended', call.calleeId, dto);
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
    if (call.status === CallStatus.CONNECTED) return this.toDto(call);
    if (
      call.status !== CallStatus.CONNECTING &&
      call.status !== CallStatus.RINGING
    ) {
      throw new AppError(
        ErrorCode.CALL_INVALID_STATE,
        HttpStatus.BAD_REQUEST,
        'Call cannot connect from this state',
      );
    }
    const updated = await this.repository.updateStatus(callId, {
      status: CallStatus.CONNECTED,
      startedAt: call.startedAt ?? new Date(),
    });
    return this.toDto(updated);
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
