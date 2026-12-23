import { describe, expect, it, jest } from '@jest/globals';
import { AppError } from '../../../src/common/app-error.js';
import { ErrorCode } from '../../../src/common/error-codes.js';
import type { AppConfigService } from '../../../src/config/config.module.js';
import type { FollowsService } from '../../../src/follows/follows.service.js';
import type { User } from '../../../src/generated/prisma/client.js';
import type { PostsService } from '../../../src/posts/posts.service.js';
import type { UsersRepository } from '../../../src/users/users.repository.js';
import { UsersService } from '../../../src/users/users.service.js';

const userId = '11111111-1111-4111-a111-111111111111';
// Seed data from before uploads went to Cloudinary.
const oldAvatar = 'https://images.unsplash.com/photo-1?w=200';

function setup(): {
  service: UsersService;
  updateProfile: jest.Mock<(id: string, data: object) => Promise<User>>;
} {
  const current = {
    id: userId,
    username: 'alexm',
    displayName: 'Alex Morales',
    bio: 'Old bio',
    avatarUrl: oldAvatar,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    postsCountBoost: 0,
    followersCountBoost: 0,
    followingCountBoost: 0,
  } as unknown as User;
  const updateProfile = jest.fn((_id: string, data: object) =>
    Promise.resolve({ ...current, ...data }),
  );
  const repository = {
    findById: jest.fn(() => Promise.resolve(current)),
    updateProfile,
    countsFor: jest.fn(() =>
      Promise.resolve({ followers: 0, following: 0, posts: 0 }),
    ),
  } as unknown as UsersRepository;
  const config = {
    get: () => 'truesee-cloud',
  } as unknown as AppConfigService;
  const service = new UsersService(
    repository,
    config,
    {} as FollowsService,
    {} as PostsService,
  );
  return { service, updateProfile };
}

describe('UsersService.updateMe', () => {
  it('saves other fields when the form sends back an unchanged old avatar', async () => {
    const { service, updateProfile } = setup();
    await service.updateMe(userId, { bio: 'New bio', avatarUrl: oldAvatar });
    expect(updateProfile).toHaveBeenCalledWith(userId, { bio: 'New bio' });
  });

  it('still refuses a new avatar that is not one of our uploads', async () => {
    const { service, updateProfile } = setup();
    const call = service.updateMe(userId, {
      avatarUrl: 'https://images.unsplash.com/photo-2?w=200',
    });
    await expect(call).rejects.toBeInstanceOf(AppError);
    await expect(call).rejects.toMatchObject({
      code: ErrorCode.AVATAR_URL_INVALID,
    });
    expect(updateProfile).not.toHaveBeenCalled();
  });
});
