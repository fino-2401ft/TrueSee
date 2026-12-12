import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FollowListQueryDto {
  @ApiPropertyOptional({ description: 'Opaque cursor from previous page' })
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50 })
  limit?: number;
}

export class PublicProfileWithFollowDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiPropertyOptional({ nullable: true })
  username: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  bio: string | null;

  @ApiPropertyOptional({ nullable: true })
  category: string | null;

  @ApiPropertyOptional({ nullable: true })
  location: string | null;

  @ApiPropertyOptional({ nullable: true })
  website: string | null;

  @ApiPropertyOptional({ nullable: true })
  work: string | null;

  @ApiProperty()
  isVerified: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ minimum: 0 })
  followerCount: number;

  @ApiProperty({ minimum: 0 })
  followingCount: number;

  @ApiProperty()
  isFollowedByMe: boolean;
}

export class FollowActionResponseDto {
  @ApiProperty()
  isFollowing: boolean;

  @ApiProperty({ type: PublicProfileWithFollowDto })
  profile: PublicProfileWithFollowDto;
}

export class FollowListItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiPropertyOptional({ nullable: true })
  username: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  bio: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty()
  isFollowedByMe: boolean;
}

export class FollowListPageDto {
  @ApiProperty({ type: FollowListItemDto, isArray: true })
  items: FollowListItemDto[];

  @ApiPropertyOptional({ nullable: true })
  nextCursor: string | null;
}
