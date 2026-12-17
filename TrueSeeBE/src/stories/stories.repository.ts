import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma, Story, User } from '../generated/prisma/client.js';
import type { CreateStoryInput } from './stories.schemas.js';

export interface StoryRow extends Story {
  author: User;
  views: { userId: string }[];
  reactions: { emoji: string }[];
  _count: { views: number; reactions: number };
}

interface StoryInclude {
  author: true;
  views: { where: { userId: string }; select: { userId: true } };
  reactions: { where: { userId: string }; select: { emoji: true } };
  _count: { select: { views: true; reactions: true } };
}

@Injectable()
export class StoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  private include(viewerId: string): StoryInclude {
    return {
      author: true,
      views: { where: { userId: viewerId }, select: { userId: true } },
      reactions: { where: { userId: viewerId }, select: { emoji: true } },
      _count: { select: { views: true, reactions: true } },
    };
  }

  /** Creates the story, or returns the one an earlier attempt created. */
  create(
    authorId: string,
    input: CreateStoryInput,
    expiresAt: Date,
  ): Promise<StoryRow> {
    const { clientStoryId, ...data } = input;
    return this.prisma.story.upsert({
      where: { authorId_clientStoryId: { authorId, clientStoryId } },
      update: {},
      create: { ...data, authorId, clientStoryId, expiresAt },
      include: this.include(authorId),
    });
  }

  /** Active stories of the viewer and the people they follow, oldest first. */
  listActive(viewerId: string, now: Date): Promise<StoryRow[]> {
    return this.prisma.story.findMany({
      where: { expiresAt: { gt: now }, ...this.visibleTo(viewerId) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: this.include(viewerId),
    });
  }

  findActive(
    storyId: string,
    viewerId: string,
    now: Date,
  ): Promise<Story | null> {
    return this.prisma.story.findFirst({
      where: {
        id: storyId,
        expiresAt: { gt: now },
        ...this.visibleTo(viewerId),
      },
    });
  }

  private visibleTo(viewerId: string): Prisma.StoryWhereInput {
    return {
      OR: [
        { authorId: viewerId },
        { author: { followers: { some: { followerId: viewerId } } } },
      ],
    };
  }

  /** Returns false when the story does not exist or belongs to someone else. */
  async deleteOwn(storyId: string, authorId: string): Promise<boolean> {
    const { count } = await this.prisma.story.deleteMany({
      where: { id: storyId, authorId },
    });
    return count > 0;
  }

  async addView(storyId: string, userId: string): Promise<void> {
    await this.prisma.storyView.createMany({
      data: [{ storyId, userId }],
      skipDuplicates: true,
    });
  }

  async setReaction(
    storyId: string,
    userId: string,
    emoji: string,
  ): Promise<void> {
    await this.prisma.storyReaction.upsert({
      where: { storyId_userId: { storyId, userId } },
      update: { emoji },
      create: { storyId, userId, emoji },
    });
  }

  async removeReaction(storyId: string, userId: string): Promise<void> {
    await this.prisma.storyReaction.deleteMany({ where: { storyId, userId } });
  }
}
