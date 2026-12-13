import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import type { NotificationType } from '../generated/prisma/client.js';
import type {
  NotificationItemDto,
  NotificationPageDto,
} from './notifications.dto.js';
import { NotificationsRepository } from './notifications.repository.js';
import type { NotificationListQueryInput } from './notifications.schemas.js';

const PREVIEW_MAX = 140;

@Injectable()
export class NotificationsService {
  constructor(private readonly repository: NotificationsRepository) {}

  async createSocialNotification(input: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId?: string | null;
    commentId?: string | null;
    previewText?: string | null;
  }): Promise<void> {
    if (input.recipientId === input.actorId) return;
    const preview =
      input.previewText == null
        ? null
        : input.previewText.trim().slice(0, PREVIEW_MAX) || null;
    await this.repository.create({
      recipientId: input.recipientId,
      actorId: input.actorId,
      type: input.type,
      postId: input.postId,
      commentId: input.commentId,
      previewText: preview,
    });
  }

  async list(
    recipientId: string,
    query: NotificationListQueryInput,
  ): Promise<NotificationPageDto> {
    const [rows, unreadCount] = await Promise.all([
      this.repository.listForRecipient({
        recipientId,
        limitPlusOne: query.limit + 1,
        cursor: query.cursor,
        unreadOnly: query.unreadOnly,
      }),
      this.repository.countUnread(recipientId),
    ]);

    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    const actorIds = page.map((r) => r.actorId);
    const followed = new Set(
      await this.repository.findFollowedIds(recipientId, actorIds),
    );

    const items: NotificationItemDto[] = page.map((row) => ({
      id: row.id,
      type: row.type,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt?.toISOString() ?? null,
      actor: {
        id: row.actor.id,
        username: row.actor.username,
        displayName: row.actor.displayName,
        avatarUrl: row.actor.avatarUrl,
        isFollowedByMe: followed.has(row.actorId),
      },
      postId: row.postId,
      commentId: row.commentId,
      previewText: row.previewText,
      postThumbnailUrl: row.post?.media[0]?.url ?? null,
      postTextPreview: row.post?.text
        ? row.post.text.slice(0, PREVIEW_MAX)
        : null,
    }));

    return {
      items,
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      unreadCount,
    };
  }

  async markRead(recipientId: string, id: string): Promise<void> {
    const found = await this.repository.findOwned(id, recipientId);
    if (!found) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Notification not found',
      );
    }
    await this.repository.markRead(id, recipientId);
  }

  async markAllRead(recipientId: string): Promise<void> {
    await this.repository.markAllRead(recipientId);
  }
}
