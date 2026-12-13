import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PostVisibility } from '../generated/prisma/enums.js';

export class CreatePostMediaDto {
  @ApiProperty({ enum: ['IMAGE', 'VIDEO'] })
  mediaType: 'IMAGE' | 'VIDEO';

  @ApiProperty({ format: 'uri' })
  url: string;

  @ApiPropertyOptional()
  durationSeconds?: number;
}

export class CreatePostRequestDto {
  @ApiProperty({ format: 'uuid' })
  clientPostId: string;

  @ApiPropertyOptional({
    maxLength: 1000,
    description: 'Optional when media is present',
  })
  text?: string;

  @ApiPropertyOptional({ enum: PostVisibility, default: PostVisibility.PUBLIC })
  visibility?: PostVisibility;

  @ApiPropertyOptional({ type: CreatePostMediaDto, isArray: true })
  media?: CreatePostMediaDto[];
}

export class PostAuthorDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiPropertyOptional({ nullable: true })
  username: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;

  @ApiProperty()
  isVerified: boolean;
}

export class PostMediaDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: ['IMAGE', 'VIDEO'] })
  mediaType: 'IMAGE' | 'VIDEO';

  @ApiProperty({ format: 'uri' })
  url: string;

  @ApiPropertyOptional({ nullable: true })
  durationSeconds?: number | null;
}

export class PostCommentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiPropertyOptional({ nullable: true })
  parentId: string | null;

  @ApiPropertyOptional({ nullable: true })
  username: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;

  @ApiProperty()
  content: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiPropertyOptional({ format: 'date-time' })
  updatedAt?: string;
}

export class CommentListDto {
  @ApiProperty({ type: PostCommentDto, isArray: true })
  items: PostCommentDto[];
}

export class PostDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  clientPostId?: string | null;

  @ApiProperty()
  text: string;

  @ApiProperty({ enum: PostVisibility })
  visibility: PostVisibility;

  @ApiProperty({ type: PostAuthorDto })
  author: PostAuthorDto;

  @ApiProperty({ type: PostMediaDto, isArray: true })
  media: PostMediaDto[];

  @ApiProperty()
  likesCount: number;

  @ApiProperty()
  commentsCount: number;

  @ApiProperty()
  sharesCount: number;

  @ApiProperty()
  isLikedByMe: boolean;

  @ApiProperty({ type: PostCommentDto, isArray: true })
  recentComments: PostCommentDto[];

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class FeedPageDto {
  @ApiProperty({ type: PostDto, isArray: true })
  items: PostDto[];

  @ApiPropertyOptional({ nullable: true })
  nextCursor: string | null;
}

export class CommentRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 300 })
  content: string;

  @ApiPropertyOptional({ format: 'uuid' })
  parentId?: string;
}
