import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { User } from '../generated/prisma/client.js';

interface FollowEdge {
  followerId: string;
  followingId: string;
  createdAt: Date;
}

interface ListFollowersParams {
  targetUserId: string;
  limitPlusOne: number;
  cursor?: { createdAt: Date; id: string };
}

interface ListFollowingParams {
  targetUserId: string;
  limitPlusOne: number;
  cursor?: { createdAt: Date; id: string };
}

@Injectable()
export class FollowsRepository {
  constructor(private readonly prisma: PrismaService) {}

  userExists(userId: string): Promise<boolean> {
    return this.prisma.user
      .count({ where: { id: userId } })
      .then((count) => count > 0);
  }

  async follow(followerId: string, followingId: string): Promise<void> {
    await this.prisma.follow.upsert({
      where: { followerId_followingId: { followerId, followingId } },
      update: {},
      create: { followerId, followingId },
    });
  }

  async unfollow(followerId: string, followingId: string): Promise<void> {
    await this.prisma.follow.deleteMany({
      where: { followerId, followingId },
    });
  }

  isFollowing(followerId: string, followingId: string): Promise<boolean> {
    return this.prisma.follow
      .count({
        where: { followerId, followingId },
      })
      .then((count) => count > 0);
  }

  getFollowerCount(userId: string): Promise<number> {
    return this.prisma.follow.count({ where: { followingId: userId } });
  }

  getFollowingCount(userId: string): Promise<number> {
    return this.prisma.follow.count({ where: { followerId: userId } });
  }

  getUserById(userId: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id: userId } });
  }

  async listFollowers(params: ListFollowersParams): Promise<FollowEdge[]> {
    const { targetUserId, limitPlusOne, cursor } = params;
    return this.prisma.follow.findMany({
      where: {
        followingId: targetUserId,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                {
                  createdAt: cursor.createdAt,
                  followerId: { lt: cursor.id },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { followerId: 'desc' }],
      take: limitPlusOne,
    });
  }

  async listFollowing(params: ListFollowingParams): Promise<FollowEdge[]> {
    const { targetUserId, limitPlusOne, cursor } = params;
    return this.prisma.follow.findMany({
      where: {
        followerId: targetUserId,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                {
                  createdAt: cursor.createdAt,
                  followingId: { lt: cursor.id },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { followingId: 'desc' }],
      take: limitPlusOne,
    });
  }

  findUsersByIds(userIds: string[]): Promise<User[]> {
    return this.prisma.user.findMany({
      where: { id: { in: userIds } },
    });
  }

  async findFollowedIdsByViewer(
    viewerId: string,
    userIds: string[],
  ): Promise<Set<string>> {
    if (userIds.length === 0) return new Set<string>();
    const rows = await this.prisma.follow.findMany({
      where: {
        followerId: viewerId,
        followingId: { in: userIds },
      },
      select: { followingId: true },
    });
    return new Set(rows.map((row) => row.followingId));
  }
}
