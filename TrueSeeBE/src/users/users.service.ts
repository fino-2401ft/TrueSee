import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { AppConfigService } from '../config/config.module.js';
import { FollowsService } from '../follows/follows.service.js';
import type { User } from '../generated/prisma/client.js';
import {
  PostsService,
  type ProfileSharePageDto,
} from '../posts/posts.service.js';
import type { FeedPageDto } from '../posts/posts.dto.js';
import type { FeedQueryInput } from '../posts/posts.schemas.js';
import { assertAllowedAvatarUrl } from './avatar-url.js';
import { isValidBio, normalizeBio } from './bio.js';
import { isValidDisplayName, normalizeDisplayName } from './display-name.js';
import type { PublicProfileDto } from './users.dto.js';
import {
  DuplicateUsernameError,
  UsersRepository,
  type ProfileUpdateData,
} from './users.repository.js';
import type {
  PatchProfileInput,
  SearchUsersQueryInput,
} from './users.schemas.js';
import { isValidUsername, normalizeUsername } from './username.js';
import type { FollowListQueryInput } from '../follows/follows.schemas.js';

export interface UserSearchPage {
  items: Array<{
    id: string;
    username: string | null;
    displayName: string | null;
    avatarUrl: string | null;
    bio: string | null;
  }>;
  nextCursor: string | null;
}

function trimOrNull(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function toPublicProfile(
  user: User,
  counts?: { posts: number; followers: number; following: number },
): PublicProfileDto {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    bio: user.bio,
    category: user.category,
    location: user.location,
    website: user.website,
    work: user.work,
    isVerified: user.isVerified,
    createdAt: user.createdAt.toISOString(),
    postsCount: counts ? counts.posts + user.postsCountBoost : undefined,
    followerCount: counts
      ? counts.followers + user.followersCountBoost
      : undefined,
    followingCount: counts
      ? counts.following + user.followingCountBoost
      : undefined,
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly repository: UsersRepository,
    private readonly config: AppConfigService,
    private readonly follows: FollowsService,
    private readonly posts: PostsService,
  ) {}

  private async findOrThrow(id: string): Promise<User> {
    const user = await this.repository.findById(id);
    if (!user) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'User not found',
      );
    }
    return user;
  }

  async listPosts(
    userId: string,
    viewerId: string,
    query: FeedQueryInput,
  ): Promise<FeedPageDto> {
    await this.findOrThrow(userId);
    return this.posts.getFeed(viewerId, query, userId);
  }

  async listShares(
    userId: string,
    viewerId: string,
    query: FollowListQueryInput,
  ): Promise<ProfileSharePageDto> {
    await this.findOrThrow(userId);
    return this.posts.listSharesForUser(userId, viewerId, query);
  }

  private async withCounts(user: User): Promise<PublicProfileDto> {
    const counts = await this.repository.countsFor(user.id);
    return toPublicProfile(user, counts);
  }

  async searchUsers(query: SearchUsersQueryInput): Promise<UserSearchPage> {
    const rows = await this.repository.searchUsers({
      q: query.q,
      limitPlusOne: query.limit + 1,
      cursor: query.cursor,
    });
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    return {
      items: page.map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        bio: u.bio,
      })),
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  async getById(id: string, viewerId: string): Promise<PublicProfileDto> {
    const user = await this.findOrThrow(id);
    if (id === viewerId) {
      return this.withCounts(user);
    }
    const base = await this.follows.getProfileWithFollowSummary(viewerId, id);
    const counts = await this.repository.countsFor(id);
    return {
      ...base,
      coverUrl: user.coverUrl,
      category: user.category,
      location: user.location,
      website: user.website,
      work: user.work,
      isVerified: user.isVerified,
      postsCount: counts.posts + user.postsCountBoost,
      followerCount:
        (base.followerCount ?? counts.followers) + user.followersCountBoost,
      followingCount:
        (base.followingCount ?? counts.following) + user.followingCountBoost,
    };
  }

  async updateMe(
    userId: string,
    input: PatchProfileInput,
  ): Promise<PublicProfileDto> {
    const current = await this.repository.findById(userId);
    if (!current) {
      throw new AppError(
        ErrorCode.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        'Authentication required',
      );
    }

    const data: ProfileUpdateData = {};

    if (input.username !== undefined) {
      if (!isValidUsername(input.username)) {
        throw new AppError(
          ErrorCode.USERNAME_INVALID,
          HttpStatus.BAD_REQUEST,
          'Username is invalid',
        );
      }
      data.username = normalizeUsername(input.username);
    }

    if (input.displayName !== undefined) {
      if (!isValidDisplayName(input.displayName)) {
        throw new AppError(
          ErrorCode.DISPLAY_NAME_INVALID,
          HttpStatus.BAD_REQUEST,
          'Display name is invalid',
        );
      }
      data.displayName = normalizeDisplayName(input.displayName);
    }

    if (input.bio !== undefined) {
      if (!isValidBio(input.bio)) {
        throw new AppError(
          ErrorCode.BIO_INVALID,
          HttpStatus.BAD_REQUEST,
          'Bio is invalid',
        );
      }
      data.bio = normalizeBio(input.bio);
    }

    // Clients send the whole form back. An avatar that did not change is not checked
    // again: one set before uploads went to Cloudinary would block every other edit.
    if (
      input.avatarUrl !== undefined &&
      input.avatarUrl !== current.avatarUrl
    ) {
      if (input.avatarUrl === null) {
        data.avatarUrl = null;
      } else {
        const cloudName = this.config.get('CLOUDINARY_CLOUD_NAME');
        if (
          !cloudName ||
          !assertAllowedAvatarUrl(userId, input.avatarUrl, cloudName)
        ) {
          throw new AppError(
            ErrorCode.AVATAR_URL_INVALID,
            HttpStatus.BAD_REQUEST,
            'Avatar URL is invalid',
          );
        }
        data.avatarUrl = input.avatarUrl;
      }
    }

    if (input.coverUrl !== undefined) {
      data.coverUrl = input.coverUrl;
    }
    if (input.category !== undefined) {
      data.category = trimOrNull(input.category) ?? null;
    }
    if (input.location !== undefined) {
      data.location = trimOrNull(input.location) ?? null;
    }
    if (input.website !== undefined) {
      data.website = trimOrNull(input.website) ?? null;
    }
    if (input.work !== undefined) {
      data.work = trimOrNull(input.work) ?? null;
    }

    const nextUsername = data.username ?? current.username;
    const nextDisplayName = data.displayName ?? current.displayName;
    const incomplete = !current.username || !current.displayName;
    if (incomplete && (!nextUsername || !nextDisplayName)) {
      throw new AppError(
        ErrorCode.VALIDATION_FAILED,
        HttpStatus.BAD_REQUEST,
        'Username and display name are required to complete your profile',
      );
    }

    try {
      const updated = await this.repository.updateProfile(userId, data);
      return this.withCounts(updated);
    } catch (error) {
      if (error instanceof DuplicateUsernameError) {
        throw new AppError(
          ErrorCode.USERNAME_TAKEN,
          HttpStatus.CONFLICT,
          'Username is already taken',
        );
      }
      throw error;
    }
  }
}
