import type { User } from '../generated/prisma/client.js';
import type { PublicProfileWithFollowDto } from './follows.dto.js';

interface ProfileSummaryInput {
  user: User;
  followerCount: number;
  followingCount: number;
  isFollowedByMe: boolean;
}

export function toPublicProfileWithFollow(
  input: ProfileSummaryInput,
): PublicProfileWithFollowDto {
  return {
    id: input.user.id,
    username: input.user.username,
    displayName: input.user.displayName,
    avatarUrl: input.user.avatarUrl,
    coverUrl: input.user.coverUrl,
    bio: input.user.bio,
    category: input.user.category,
    location: input.user.location,
    website: input.user.website,
    work: input.user.work,
    isVerified: input.user.isVerified,
    createdAt: input.user.createdAt.toISOString(),
    followerCount: input.followerCount + input.user.followersCountBoost,
    followingCount: input.followingCount + input.user.followingCountBoost,
    isFollowedByMe: input.isFollowedByMe,
  };
}
