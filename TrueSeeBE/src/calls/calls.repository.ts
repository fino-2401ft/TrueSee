import { Injectable } from '@nestjs/common';
import {
  CallMediaType,
  CallStatus,
  ConversationType,
  type Call,
  type Conversation,
  type ConversationMember,
  type User,
} from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';

export type CallWithUsers = Call & {
  caller: User;
  callee: User;
};

type ConversationWithMembers = Conversation & { members: ConversationMember[] };

export const ACTIVE_STATUSES: CallStatus[] = [
  CallStatus.RINGING,
  CallStatus.CONNECTING,
  CallStatus.CONNECTED,
];

@Injectable()
export class CallsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findConversation(id: string): Promise<ConversationWithMembers | null> {
    return this.prisma.conversation.findUnique({
      where: { id },
      include: { members: true },
    });
  }

  /** Active call for either user (any conversation) — FR-009 busy. */
  findActiveForUser(userId: string): Promise<Call | null> {
    return this.prisma.call.findFirst({
      where: {
        status: { in: ACTIVE_STATUSES },
        OR: [{ callerId: userId }, { calleeId: userId }],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  create(params: {
    id: string;
    conversationId: string;
    callerId: string;
    calleeId: string;
    mediaType: CallMediaType;
    livekitRoomName: string;
    status?: CallStatus;
    endedAt?: Date;
  }): Promise<CallWithUsers> {
    return this.prisma.call.create({
      data: {
        id: params.id,
        conversationId: params.conversationId,
        callerId: params.callerId,
        calleeId: params.calleeId,
        mediaType: params.mediaType,
        livekitRoomName: params.livekitRoomName,
        status: params.status ?? CallStatus.RINGING,
        endedAt: params.endedAt ?? null,
      },
      include: { caller: true, callee: true },
    });
  }

  findById(id: string): Promise<CallWithUsers | null> {
    return this.prisma.call.findUnique({
      where: { id },
      include: { caller: true, callee: true },
    });
  }

  /**
   * Moves a call to a new status only if it is still in one of `from`.
   * Returns null when another request or the ring timer changed it first.
   */
  async transition(
    id: string,
    from: CallStatus[],
    data: { status: CallStatus; startedAt?: Date; endedAt?: Date },
  ): Promise<CallWithUsers | null> {
    const { count } = await this.prisma.call.updateMany({
      where: { id, status: { in: from } },
      data,
    });
    return count === 0 ? null : this.findById(id);
  }

  listForConversation(params: {
    conversationId: string;
    limitPlusOne: number;
    cursorCreatedAt?: Date;
    cursorId?: string;
  }): Promise<CallWithUsers[]> {
    const { conversationId, limitPlusOne, cursorCreatedAt, cursorId } = params;
    return this.prisma.call.findMany({
      where: {
        conversationId,
        ...(cursorCreatedAt && cursorId
          ? {
              OR: [
                { createdAt: { lt: cursorCreatedAt } },
                { createdAt: cursorCreatedAt, id: { lt: cursorId } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limitPlusOne,
      include: { caller: true, callee: true },
    });
  }

  isDirectConversation(type: ConversationType): boolean {
    return type === ConversationType.DIRECT;
  }
}
