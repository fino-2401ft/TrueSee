import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type {
  Notification,
  NotificationType,
  Post,
  PostMedia,
  User,
} from '../generated/prisma/client.js';

export type NotificationRow = Notification & {
  actor: User;
  post: (Post & { media: PostMedia[] }) | null;
};

@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId?: string | null;
    commentId?: string | null;
    previewText?: string | null;
  }): Promise<Notification> {
    return this.prisma.notification.create({
      data: {
        recipientId: input.recipientId,
        actorId: input.actorId,
        type: input.type,
        postId: input.postId ?? null,
        commentId: input.commentId ?? null,
        previewText: input.previewText ?? null,
      },
    });
  }

  async listForRecipient(input: {
    recipientId: string;
    limitPlusOne: number;
    cursor?: string;
    unreadOnly?: boolean;
  }): Promise<NotificationRow[]> {
    return this.prisma.notification.findMany({
      where: {
        recipientId: input.recipientId,
        ...(input.unreadOnly ? { readAt: null } : {}),
      },
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
      take: input.limitPlusOne,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        actor: true,
        post: {
          include: { media: { orderBy: { createdAt: 'asc' }, take: 1 } },
        },
      },
    });
  }

  countUnread(recipientId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { recipientId, readAt: null },
    });
  }

  findOwned(id: string, recipientId: string): Promise<Notification | null> {
    return this.prisma.notification.findFirst({
      where: { id, recipientId },
    });
  }

  markRead(id: string, recipientId: string): Promise<{ count: number }> {
    return this.prisma.notification.updateMany({
      where: { id, recipientId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  markAllRead(recipientId: string): Promise<{ count: number }> {
    return this.prisma.notification.updateMany({
      where: { recipientId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  findFollowedIds(viewerId: string, actorIds: string[]): Promise<string[]> {
    if (actorIds.length === 0) return Promise.resolve([]);
    return this.prisma.follow
      .findMany({
        where: { followerId: viewerId, followingId: { in: actorIds } },
        select: { followingId: true },
      })
      .then((rows) => rows.map((r) => r.followingId));
  }
}
