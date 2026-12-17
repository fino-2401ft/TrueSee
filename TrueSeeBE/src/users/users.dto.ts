import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PublicProfileDto {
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

  @ApiPropertyOptional({ minimum: 0 })
  postsCount?: number;

  @ApiPropertyOptional({ minimum: 0 })
  followerCount?: number;

  @ApiPropertyOptional({ minimum: 0 })
  followingCount?: number;

  @ApiPropertyOptional()
  isFollowedByMe?: boolean;
}

export class PatchProfileRequestDto {
  @ApiPropertyOptional({ minLength: 3, maxLength: 30 })
  username?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 50 })
  displayName?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 160 })
  bio?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Cloudinary secure_url for this user folder, or null to clear',
  })
  avatarUrl?: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverUrl?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 80 })
  category?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 120 })
  location?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 200 })
  website?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 160 })
  work?: string | null;
}
