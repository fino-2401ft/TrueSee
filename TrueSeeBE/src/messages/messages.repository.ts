import { Injectable } from '@nestjs/common';
import {
  MessageKind,
  type Message,
  type MessageMedia,
  type User,
} from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';

export type MessageWithRelations = Message & {
  media: MessageMedia[];
  sender: User;
  deliveryReceipts: { userId: string; deliveredAt: Date }[];
  readReceipts: { userId: string; readAt: Date; user: User }[];
};

@Injectable()
export class MessagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByClientMessageId(
    senderId: string,
    clientMessageId: string,
  ): Promise<MessageWithRelations | null> {
    return this.prisma.message.findUnique({
      where: { senderId_clientMessageId: { senderId, clientMessageId } },
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
        sender: true,
        deliveryReceipts: true,
        readReceipts: { include: { user: true } },
      },
    });
  }

  findById(id: string): Promise<MessageWithRelations | null> {
    return this.prisma.message.findUnique({
      where: { id },
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
        sender: true,
        deliveryReceipts: true,
        readReceipts: { include: { user: true } },
      },
    });
  }

  async createMessage(params: {
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    kind: MessageKind;
    body: string | null;
    media?: {
      cloudinaryPublicId: string;
      secureUrl: string;
      resourceType: string;
      durationSeconds?: number;
      width?: number;
      height?: number;
    }[];
  }): Promise<MessageWithRelations> {
    const created = await this.prisma.message.create({
      data: {
        conversationId: params.conversationId,
        senderId: params.senderId,
        clientMessageId: params.clientMessageId,
        kind: params.kind,
        body: params.body,
        media: params.media?.length
          ? {
              create: params.media.map((m, i) => ({
                cloudinaryPublicId: m.cloudinaryPublicId,
                secureUrl: m.secureUrl,
                resourceType: m.resourceType,
                durationSeconds: m.durationSeconds,
                width: m.width,
                height: m.height,
                sortOrder: i,
              })),
            }
          : undefined,
      },
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
        sender: true,
        deliveryReceipts: true,
        readReceipts: { include: { user: true } },
      },
    });
    await this.prisma.conversation.update({
      where: { id: params.conversationId },
      data: { updatedAt: new Date() },
    });
    return created;
  }

  listInConversation(params: {
    conversationId: string;
    limitPlusOne: number;
    cursorCreatedAt?: Date;
    cursorId?: string;
  }): Promise<MessageWithRelations[]> {
    const { conversationId, limitPlusOne, cursorCreatedAt, cursorId } = params;
    return this.prisma.message.findMany({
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
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
        sender: true,
        deliveryReceipts: true,
        readReceipts: { include: { user: true } },
      },
    });
  }

  syncForUser(params: {
    conversationIds: string[];
    since?: Date;
    limitPlusOne: number;
    cursorCreatedAt?: Date;
    cursorId?: string;
  }): Promise<MessageWithRelations[]> {
    const { conversationIds, since, limitPlusOne, cursorCreatedAt, cursorId } =
      params;
    if (conversationIds.length === 0) return Promise.resolve([]);
    return this.prisma.message.findMany({
      where: {
        conversationId: { in: conversationIds },
        ...(since ? { createdAt: { gt: since } } : {}),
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
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
        sender: true,
        deliveryReceipts: true,
        readReceipts: { include: { user: true } },
      },
    });
  }

  activeMemberUserIds(conversationId: string): Promise<string[]> {
    return this.prisma.conversationMember
      .findMany({
        where: { conversationId, leftAt: null },
        select: { userId: true },
      })
      .then((rows) => rows.map((r) => r.userId));
  }

  /** Title of a group chat; null for a direct chat. */
  async groupTitle(conversationId: string): Promise<string | null> {
    const row = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { type: true, title: true },
    });
    return row?.type === 'GROUP' ? row.title?.trim() || 'Group' : null;
  }

  async ackDelivered(messageId: string, userId: string): Promise<void> {
    await this.prisma.messageDeliveryReceipt.upsert({
      where: { messageId_userId: { messageId, userId } },
      create: { messageId, userId },
      update: {},
    });
    await this.prisma.conversationMember.updateMany({
      where: {
        userId,
        conversation: { messages: { some: { id: messageId } } },
        leftAt: null,
      },
      data: { lastDeliveredAt: new Date() },
    });
  }

  conversationIdsForUser(userId: string): Promise<string[]> {
    return this.prisma.conversationMember
      .findMany({
        where: { userId, leftAt: null },
        select: { conversationId: true },
      })
      .then((rows) => rows.map((r) => r.conversationId));
  }
}
