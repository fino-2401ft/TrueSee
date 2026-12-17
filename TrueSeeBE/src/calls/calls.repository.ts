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

const ACTIVE_STATUSES: CallStatus[] = [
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
    conversationId: string;
    callerId: string;
    calleeId: string;
    mediaType: CallMediaType;
    livekitRoomName: string;
    status?: CallStatus;
  }): Promise<CallWithUsers> {
    return this.prisma.call.create({
      data: {
        conversationId: params.conversationId,
        callerId: params.callerId,
        calleeId: params.calleeId,
        mediaType: params.mediaType,
        livekitRoomName: params.livekitRoomName,
        status: params.status ?? CallStatus.RINGING,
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

  updateStatus(
    id: string,
    data: {
      status: CallStatus;
      startedAt?: Date | null;
      endedAt?: Date | null;
      livekitRoomName?: string;
    },
  ): Promise<CallWithUsers> {
    return this.prisma.call.update({
      where: { id },
      data,
      include: { caller: true, callee: true },
    });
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
