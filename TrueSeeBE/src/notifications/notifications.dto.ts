import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class NotificationActorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  username!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  displayName!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  avatarUrl!: string | null;

  @ApiProperty()
  isFollowedByMe!: boolean;
}

export class NotificationItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: ['LIKE', 'COMMENT', 'SHARE', 'FOLLOW'] })
  type!: 'LIKE' | 'COMMENT' | 'SHARE' | 'FOLLOW';

  @ApiProperty()
  createdAt!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  readAt!: string | null;

  @ApiProperty({ type: NotificationActorDto })
  actor!: NotificationActorDto;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'uuid' })
  postId!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'uuid' })
  commentId!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  previewText!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  postThumbnailUrl!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  postTextPreview!: string | null;
}

export class NotificationPageDto {
  @ApiProperty({ type: [NotificationItemDto] })
  items!: NotificationItemDto[];

  @ApiPropertyOptional({ nullable: true, type: String })
  nextCursor!: string | null;

  @ApiProperty()
  unreadCount!: number;
}
