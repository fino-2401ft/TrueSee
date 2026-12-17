import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationType } from '../generated/prisma/enums.js';
import { toPublicProfileWithFollow } from './follow-summary.js';
import { decodeFollowCursor, encodeFollowCursor } from './follow-pagination.js';
import type {
  FollowActionResponseDto,
  FollowListItemDto,
  FollowListPageDto,
  PublicProfileWithFollowDto,
} from './follows.dto.js';
import { FollowsRepository } from './follows.repository.js';
import type { FollowListQueryInput } from './follows.schemas.js';

@Injectable()
export class FollowsService {
  constructor(
    private readonly repository: FollowsRepository,
    private readonly notifications: NotificationsService,
  ) {}

  private async ensureTargetExists(targetUserId: string): Promise<void> {
    const exists = await this.repository.userExists(targetUserId);
    if (!exists) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'User not found',
      );
    }
  }

  private assertNotSelf(viewerId: string, targetUserId: string): void {
    if (viewerId === targetUserId) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Cannot follow yourself',
      );
    }
  }

  async getProfileWithFollowSummary(
    viewerId: string,
    targetUserId: string,
  ): Promise<PublicProfileWithFollowDto> {
    const user = await this.repository.getUserById(targetUserId);
    if (!user) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'User not found',
      );
    }

    const [followerCount, followingCount, isFollowedByMe] = await Promise.all([
      this.repository.getFollowerCount(targetUserId),
      this.repository.getFollowingCount(targetUserId),
      this.repository.isFollowing(viewerId, targetUserId),
    ]);

    return toPublicProfileWithFollow({
      user,
      followerCount,
      followingCount,
      isFollowedByMe,
    });
  }

  async follow(
    viewerId: string,
    targetUserId: string,
  ): Promise<FollowActionResponseDto> {
    this.assertNotSelf(viewerId, targetUserId);
    await this.ensureTargetExists(targetUserId);
    const already = await this.repository.isFollowing(viewerId, targetUserId);
    await this.repository.follow(viewerId, targetUserId);
    if (!already) {
      await this.notifications.createSocialNotification({
        recipientId: targetUserId,
        actorId: viewerId,
        type: NotificationType.FOLLOW,
      });
    }
    return {
      isFollowing: true,
      profile: await this.getProfileWithFollowSummary(viewerId, targetUserId),
    };
  }

  async unfollow(
    viewerId: string,
    targetUserId: string,
  ): Promise<FollowActionResponseDto> {
    this.assertNotSelf(viewerId, targetUserId);
    await this.ensureTargetExists(targetUserId);
    await this.repository.unfollow(viewerId, targetUserId);
    return {
      isFollowing: false,
      profile: await this.getProfileWithFollowSummary(viewerId, targetUserId),
    };
  }

  async listFollowers(
    viewerId: string,
    targetUserId: string,
    query: FollowListQueryInput,
  ): Promise<FollowListPageDto> {
    await this.ensureTargetExists(targetUserId);

    const cursor = query.cursor
      ? (() => {
          const parsed = decodeFollowCursor(query.cursor);
          return { createdAt: new Date(parsed.createdAt), id: parsed.id };
        })()
      : undefined;

    const rows = await this.repository.listFollowers({
      targetUserId,
      limitPlusOne: query.limit + 1,
      cursor,
    });
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    const userIds = page.map((row) => row.followerId);

    const [users, followedByViewer] = await Promise.all([
      this.repository.findUsersByIds(userIds),
      this.repository.findFollowedIdsByViewer(viewerId, userIds),
    ]);

    const userMap = new Map(users.map((user) => [user.id, user]));
    const items: FollowListItemDto[] = page
      .map((row) => {
        const user = userMap.get(row.followerId);
        if (!user) return null;
        return {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          bio: user.bio,
          createdAt: user.createdAt.toISOString(),
          isFollowedByMe: followedByViewer.has(user.id),
        };
      })
      .filter((item): item is FollowListItemDto => Boolean(item));

    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        hasMore && last
          ? encodeFollowCursor({
              createdAt: last.createdAt.toISOString(),
              id: last.followerId,
            })
          : null,
    };
  }

  async listFollowing(
    viewerId: string,
    targetUserId: string,
    query: FollowListQueryInput,
  ): Promise<FollowListPageDto> {
    await this.ensureTargetExists(targetUserId);

    const cursor = query.cursor
      ? (() => {
          const parsed = decodeFollowCursor(query.cursor);
          return { createdAt: new Date(parsed.createdAt), id: parsed.id };
        })()
      : undefined;

    const rows = await this.repository.listFollowing({
      targetUserId,
      limitPlusOne: query.limit + 1,
      cursor,
    });
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    const userIds = page.map((row) => row.followingId);

    const [users, followedByViewer] = await Promise.all([
      this.repository.findUsersByIds(userIds),
      this.repository.findFollowedIdsByViewer(viewerId, userIds),
    ]);

    const userMap = new Map(users.map((user) => [user.id, user]));
    const items: FollowListItemDto[] = page
      .map((row) => {
        const user = userMap.get(row.followingId);
        if (!user) return null;
        return {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          bio: user.bio,
          createdAt: user.createdAt.toISOString(),
          isFollowedByMe: followedByViewer.has(user.id),
        };
      })
      .filter((item): item is FollowListItemDto => Boolean(item));

    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        hasMore && last
          ? encodeFollowCursor({
              createdAt: last.createdAt.toISOString(),
              id: last.followingId,
            })
          : null,
    };
  }
}
