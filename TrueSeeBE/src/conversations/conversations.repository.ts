import { Injectable } from '@nestjs/common';
import {
  ConversationMemberRole,
  ConversationType,
  type Conversation,
  type ConversationMember,
  type Message,
  type User,
} from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';

export type MemberWithUser = ConversationMember & { user: User };
export type ConversationWithMembers = Conversation & {
  members: MemberWithUser[];
};

@Injectable()
export class ConversationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  userExists(userId: string): Promise<boolean> {
    return this.prisma.user.count({ where: { id: userId } }).then((c) => c > 0);
  }

  hasFollowEdge(a: string, b: string): Promise<boolean> {
    return this.prisma.follow
      .count({
        where: {
          OR: [
            { followerId: a, followingId: b },
            { followerId: b, followingId: a },
          ],
        },
      })
      .then((c) => c > 0);
  }

  findDirectByKey(directKey: string): Promise<ConversationWithMembers | null> {
    return this.prisma.conversation.findUnique({
      where: { directKey },
      include: { members: { include: { user: true } } },
    });
  }

  createDirect(params: {
    createdById: string;
    peerUserId: string;
    directKey: string;
  }): Promise<ConversationWithMembers> {
    const { createdById, peerUserId, directKey } = params;
    return this.prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        directKey,
        createdById,
        members: {
          create: [
            { userId: createdById, role: ConversationMemberRole.MEMBER },
            { userId: peerUserId, role: ConversationMemberRole.MEMBER },
          ],
        },
      },
      include: { members: { include: { user: true } } },
    });
  }

  createGroup(params: {
    createdById: string;
    title: string;
    memberIds: string[];
  }): Promise<ConversationWithMembers> {
    const { createdById, title, memberIds } = params;
    const uniqueOthers = [
      ...new Set(memberIds.filter((id) => id !== createdById)),
    ];
    return this.prisma.conversation.create({
      data: {
        type: ConversationType.GROUP,
        title,
        createdById,
        members: {
          create: [
            { userId: createdById, role: ConversationMemberRole.OWNER },
            ...uniqueOthers.map((userId) => ({
              userId,
              role: ConversationMemberRole.MEMBER,
            })),
          ],
        },
      },
      include: { members: { include: { user: true } } },
    });
  }

  findById(id: string): Promise<ConversationWithMembers | null> {
    return this.prisma.conversation.findUnique({
      where: { id },
      include: { members: { include: { user: true } } },
    });
  }

  findActiveMembership(
    conversationId: string,
    userId: string,
  ): Promise<ConversationMember | null> {
    return this.prisma.conversationMember.findFirst({
      where: { conversationId, userId, leftAt: null },
    });
  }

  async listForUser(params: {
    userId: string;
    limitPlusOne: number;
    cursorUpdatedAt?: Date;
    cursorId?: string;
    q?: string;
  }): Promise<ConversationWithMembers[]> {
    const { userId, limitPlusOne, cursorUpdatedAt, cursorId, q } = params;
    const memberships = await this.prisma.conversationMember.findMany({
      where: { userId, leftAt: null },
      select: { conversationId: true },
    });
    const ids = memberships.map((m) => m.conversationId);
    if (ids.length === 0) return [];

    return this.prisma.conversation.findMany({
      where: {
        id: { in: ids },
        ...(cursorUpdatedAt && cursorId
          ? {
              OR: [
                { updatedAt: { lt: cursorUpdatedAt } },
                { updatedAt: cursorUpdatedAt, id: { lt: cursorId } },
              ],
            }
          : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                {
                  members: {
                    some: {
                      leftAt: null,
                      userId: { not: userId },
                      OR: [
                        {
                          user: {
                            username: { contains: q, mode: 'insensitive' },
                          },
                        },
                        {
                          user: {
                            displayName: { contains: q, mode: 'insensitive' },
                          },
                        },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limitPlusOne,
      include: { members: { include: { user: true } } },
    });
  }

  lastMessage(conversationId: string): Promise<Message | null> {
    return this.prisma.message.findFirst({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
    });
  }

  findMessage(messageId: string): Promise<Message | null> {
    return this.prisma.message.findUnique({ where: { id: messageId } });
  }

  unreadCount(
    conversationId: string,
    userId: string,
    lastReadAt: Date | null,
  ): Promise<number> {
    return this.prisma.message.count({
      where: {
        conversationId,
        senderId: { not: userId },
        ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
      },
    });
  }

  /** True when there was something new to read. */
  async markRead(params: {
    conversationId: string;
    userId: string;
    readAt: Date;
    upToCreatedAt: Date;
  }): Promise<boolean> {
    const { conversationId, userId, readAt, upToCreatedAt } = params;
    await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId, leftAt: null },
      data: { lastReadAt: readAt },
    });
    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        senderId: { not: userId },
        createdAt: { lte: upToCreatedAt },
      },
      select: { id: true },
    });
    if (messages.length === 0) return false;
    const created = await this.prisma.messageReadReceipt.createMany({
      data: messages.map((m) => ({
        messageId: m.id,
        userId,
        readAt,
      })),
      skipDuplicates: true,
    });
    return created.count > 0;
  }

  rename(
    conversationId: string,
    title: string,
  ): Promise<ConversationWithMembers> {
    return this.prisma.conversation.update({
      where: { id: conversationId },
      data: { title },
      include: { members: { include: { user: true } } },
    });
  }

  async addMembers(
    conversationId: string,
    userIds: string[],
  ): Promise<ConversationWithMembers> {
    for (const userId of userIds) {
      const existing = await this.prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });
      if (existing?.leftAt) {
        await this.prisma.conversationMember.update({
          where: { id: existing.id },
          data: {
            leftAt: null,
            joinedAt: new Date(),
            role: ConversationMemberRole.MEMBER,
          },
        });
      } else if (!existing) {
        await this.prisma.conversationMember.create({
          data: {
            conversationId,
            userId,
            role: ConversationMemberRole.MEMBER,
          },
        });
      }
    }
    return this.findById(conversationId) as Promise<ConversationWithMembers>;
  }

  async softLeave(conversationId: string, userId: string): Promise<void> {
    await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId, leftAt: null },
      data: { leftAt: new Date() },
    });
  }

  async transferOwnership(
    conversationId: string,
    fromUserId: string,
    toUserId: string,
  ): Promise<ConversationWithMembers> {
    await this.prisma.$transaction([
      this.prisma.conversationMember.updateMany({
        where: { conversationId, userId: fromUserId, leftAt: null },
        data: { role: ConversationMemberRole.MEMBER },
      }),
      this.prisma.conversationMember.updateMany({
        where: { conversationId, userId: toUserId, leftAt: null },
        data: { role: ConversationMemberRole.OWNER },
      }),
    ]);
    return this.findById(conversationId) as Promise<ConversationWithMembers>;
  }

  listEligibleDmPeers(viewerId: string, limit = 40): Promise<User[]> {
    return this.prisma.user.findMany({
      where: {
        id: { not: viewerId },
        OR: [
          { followers: { some: { followerId: viewerId } } },
          { following: { some: { followingId: viewerId } } },
        ],
      },
      take: limit,
      orderBy: { username: 'asc' },
    });
  }
}
