import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma, type User } from '../generated/prisma/client.js';

export class DuplicateUsernameError extends Error {
  constructor() {
    super('Username already taken');
    this.name = 'DuplicateUsernameError';
  }
}

export interface ProfileUpdateData {
  username?: string;
  displayName?: string;
  bio?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  category?: string | null;
  location?: string | null;
  website?: string | null;
  work?: string | null;
}

export interface ProfileCounts {
  posts: number;
  followers: number;
  following: number;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  searchUsers(input: {
    q: string;
    limitPlusOne: number;
    cursor?: string;
  }): Promise<User[]> {
    // People often type a username the way it is shown: "@maya".
    const q = input.q.trim().replace(/^@/, '');
    if (q.length === 0) return Promise.resolve([]);
    return this.prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: q, mode: 'insensitive' } },
          { displayName: { contains: q, mode: 'insensitive' } },
        ],
      },
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
      take: input.limitPlusOne,
      orderBy: [{ username: 'asc' }, { id: 'asc' }],
    });
  }

  async countsFor(userId: string): Promise<ProfileCounts> {
    const [posts, followers, following] = await Promise.all([
      this.prisma.post.count({ where: { authorId: userId } }),
      this.prisma.follow.count({ where: { followingId: userId } }),
      this.prisma.follow.count({ where: { followerId: userId } }),
    ]);
    return { posts, followers, following };
  }

  async updateProfile(userId: string, data: ProfileUpdateData): Promise<User> {
    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new DuplicateUsernameError();
      }
      throw error;
    }
  }
}
