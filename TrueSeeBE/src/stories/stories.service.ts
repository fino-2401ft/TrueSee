import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import type { Story } from '../generated/prisma/client.js';
import type { StoryDto, StoryFeedDto, StoryGroupDto } from './stories.dto.js';
import { StoriesRepository, type StoryRow } from './stories.repository.js';
import type { CreateStoryInput } from './stories.schemas.js';

export const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class StoriesService {
  constructor(private readonly repository: StoriesRepository) {}

  private toDto(row: StoryRow, viewerId: string): StoryDto {
    const mine = row.authorId === viewerId;
    return {
      id: row.id,
      mediaType: row.mediaType,
      mediaUrl: row.mediaUrl,
      durationSeconds: row.durationSeconds,
      caption: row.caption,
      location: row.location,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      isSeen: mine || row.views.length > 0,
      myReaction: row.reactions[0]?.emoji ?? null,
      viewsCount: mine ? row._count.views : null,
      reactionsCount: mine ? row._count.reactions : null,
    };
  }

  async create(userId: string, input: CreateStoryInput): Promise<StoryDto> {
    const expiresAt = new Date(Date.now() + STORY_LIFETIME_MS);
    const row = await this.repository.create(userId, input, expiresAt);
    return this.toDto(row, userId);
  }

  /** One group per author: mine, then unseen, then seen; newest first. */
  async list(viewerId: string): Promise<StoryFeedDto> {
    const rows = await this.repository.listActive(viewerId, new Date());
    const groups = new Map<string, StoryGroupDto>();
    for (const row of rows) {
      let group = groups.get(row.authorId);
      if (!group) {
        const { id, username, displayName, avatarUrl } = row.author;
        group = {
          author: { id, username, displayName, avatarUrl },
          stories: [],
        };
        groups.set(row.authorId, group);
      }
      group.stories.push(this.toDto(row, viewerId));
    }
    const rank = (g: StoryGroupDto): number =>
      g.author.id === viewerId ? 0 : g.stories.some((s) => !s.isSeen) ? 1 : 2;
    const latest = (g: StoryGroupDto): string =>
      g.stories[g.stories.length - 1]?.createdAt ?? '';
    return {
      items: [...groups.values()].sort(
        (a, b) => rank(a) - rank(b) || latest(b).localeCompare(latest(a)),
      ),
    };
  }

  async delete(storyId: string, userId: string): Promise<void> {
    if (!(await this.repository.deleteOwn(storyId, userId))) throw notFound();
  }

  async markViewed(storyId: string, userId: string): Promise<void> {
    const story = await this.requireVisible(storyId, userId);
    if (story.authorId === userId) return;
    await this.repository.addView(storyId, userId);
  }

  async react(storyId: string, userId: string, emoji: string): Promise<void> {
    const story = await this.requireVisible(storyId, userId);
    if (story.authorId === userId) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Cannot react to your own story',
      );
    }
    await this.repository.setReaction(storyId, userId, emoji);
  }

  async removeReaction(storyId: string, userId: string): Promise<void> {
    await this.repository.removeReaction(storyId, userId);
  }

  /** Hidden and expired stories look the same as missing ones. */
  private async requireVisible(
    storyId: string,
    viewerId: string,
  ): Promise<Story> {
    const story = await this.repository.findActive(
      storyId,
      viewerId,
      new Date(),
    );
    if (!story) throw notFound();
    return story;
  }
}

function notFound(): AppError {
  return new AppError(
    ErrorCode.NOT_FOUND,
    HttpStatus.NOT_FOUND,
    'Story not found',
  );
}
