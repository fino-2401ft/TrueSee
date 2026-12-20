import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PostDto } from '../posts/posts.dto.js';
import type { RecommendationMode } from './hybrid-scoring.js';

export class RecommendedPostDto extends PostDto {
  @ApiProperty()
  recommendationScore: number;

  @ApiProperty()
  recommendationReason: string;
}

export class RecommendedFeedPageDto {
  @ApiProperty({ type: RecommendedPostDto, isArray: true })
  items: RecommendedPostDto[];

  @ApiPropertyOptional({ nullable: true })
  nextOffset: number | null;

  @ApiProperty({ enum: ['hybrid', 'cold_start'] })
  mode: RecommendationMode;
}

export class RecommendedUserDto {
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

  @ApiPropertyOptional({ nullable: true })
  category: string | null;

  @ApiPropertyOptional({ nullable: true })
  location: string | null;

  @ApiProperty()
  isVerified: boolean;

  @ApiProperty()
  mutualCount: number;

  @ApiProperty()
  score: number;

  @ApiProperty()
  reason: string;
}

export class RecommendedUsersResponseDto {
  @ApiProperty({ type: RecommendedUserDto, isArray: true })
  items: RecommendedUserDto[];
}

