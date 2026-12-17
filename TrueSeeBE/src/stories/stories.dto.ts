import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PostMediaType } from '../generated/prisma/enums.js';
import { STORY_EMOJIS } from './stories.schemas.js';

export class CreateStoryRequestDto {
  @ApiProperty({ format: 'uuid', description: 'Makes retries safe' })
  clientStoryId: string;

  @ApiProperty({ enum: PostMediaType })
  mediaType: PostMediaType;

  @ApiProperty({ format: 'uri' })
  mediaUrl: string;

  @ApiPropertyOptional({ description: 'Required for videos, at most 30' })
  durationSeconds?: number;

  @ApiPropertyOptional({ maxLength: 150 })
  caption?: string;

  @ApiPropertyOptional({ maxLength: 60 })
  location?: string;
}

export class StoryReactionRequestDto {
  @ApiProperty({ enum: STORY_EMOJIS })
  emoji: string;
}

export class StoryAuthorDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiPropertyOptional({ nullable: true })
  username: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;
}

export class StoryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: PostMediaType })
  mediaType: PostMediaType;

  @ApiProperty({ format: 'uri' })
  mediaUrl: string;

  @ApiPropertyOptional({ nullable: true })
  durationSeconds: number | null;

  @ApiPropertyOptional({ nullable: true })
  caption: string | null;

  @ApiPropertyOptional({ nullable: true })
  location: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  expiresAt: string;

  @ApiProperty()
  isSeen: boolean;

  @ApiPropertyOptional({ nullable: true })
  myReaction: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Author only' })
  viewsCount: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Author only' })
  reactionsCount: number | null;
}

export class StoryGroupDto {
  @ApiProperty({ type: StoryAuthorDto })
  author: StoryAuthorDto;

  @ApiProperty({ type: StoryDto, isArray: true, description: 'Oldest first' })
  stories: StoryDto[];
}

export class StoryFeedDto {
  @ApiProperty({ type: StoryGroupDto, isArray: true })
  items: StoryGroupDto[];
}
