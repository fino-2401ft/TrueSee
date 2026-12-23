import { jest } from '@jest/globals';
import type { PrismaService } from '../../../src/database/prisma.service.js';
import { RecommendationsRepository } from '../../../src/recommendations/recommendations.repository.js';

describe('RecommendationsRepository.listPermittedCandidatePosts', () => {
  it('detects viewer likes even when viewerId is outside the 50-row like sample', async () => {
    const viewerId = 'viewer-1';
    const postFindMany = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([
      {
        id: 'post-liked',
        authorId: 'author-1',
        likes: Array.from({ length: 50 }, (_, i) => ({
          userId: `other-${i}`,
        })),
        comments: [{ userId: 'commenter-1' }, { userId: viewerId }],
      },
      {
        id: 'post-not-liked',
        authorId: 'author-2',
        likes: [{ userId: 'other-99' }],
        comments: [],
      },
    ]);
    const postLikeFindMany = jest
      .fn<() => Promise<Array<{ postId: string }>>>()
      .mockResolvedValue([{ postId: 'post-liked' }]);

    const prisma = {
      post: { findMany: postFindMany },
      postLike: { findMany: postLikeFindMany },
    } as unknown as PrismaService;

    const repo = new RecommendationsRepository(prisma);
    const result = await repo.listPermittedCandidatePosts(viewerId, 200);

    expect(postLikeFindMany).toHaveBeenCalledWith({
      where: {
        userId: viewerId,
        postId: { in: ['post-liked', 'post-not-liked'] },
      },
      select: { postId: true },
    });
    expect(result[0]?.likes).toEqual([{ userId: viewerId }]);
    expect(result[0]?.engagedUserIds.has('other-0')).toBe(true);
    expect(result[0]?.engagedUserIds.has('commenter-1')).toBe(true);
    expect(result[0]?.engagedUserIds.has(viewerId)).toBe(false);
    expect(result[1]?.likes).toEqual([]);
  });

  it('skips the viewer-like lookup when there are no candidate posts', async () => {
    const postFindMany = jest
      .fn<() => Promise<unknown[]>>()
      .mockResolvedValue([]);
    const postLikeFindMany = jest.fn();

    const prisma = {
      post: { findMany: postFindMany },
      postLike: { findMany: postLikeFindMany },
    } as unknown as PrismaService;

    const repo = new RecommendationsRepository(prisma);
    const result = await repo.listPermittedCandidatePosts('viewer-1', 200);

    expect(result).toEqual([]);
    expect(postLikeFindMany).not.toHaveBeenCalled();
  });
});

describe('RecommendationsRepository.listCandidateUsers', () => {
  it('filters out unnamed and whitespace-only profiles and maps followsViewer and postsCount', async () => {
    const viewerId = 'viewer-1';
    const userFindMany = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([
      {
        id: 'named-follower',
        username: 'alice',
        displayName: 'Alice',
        avatarUrl: null,
        bio: null,
        category: 'AI',
        location: 'Da Nang',
        work: 'VKU',
        isVerified: false,
        _count: { followers: 3, posts: 4 },
      },
      {
        id: 'blank-user',
        username: '   ',
        displayName: '  ',
        avatarUrl: null,
        bio: null,
        category: null,
        location: null,
        work: null,
        isVerified: false,
        _count: { followers: 0, posts: 0 },
      },
      {
        id: 'username-only',
        username: 'bob',
        displayName: null,
        avatarUrl: null,
        bio: null,
        category: null,
        location: null,
        work: null,
        isVerified: false,
        _count: { followers: 1, posts: 0 },
      },
    ]);
    const followFindMany = jest
      .fn<
        (args: {
          where: { followingId?: string | { in: string[] } };
        }) => Promise<Array<{ followerId?: string; followingId?: string }>>
      >()
      .mockImplementation((args) => {
        if (args.where.followingId === viewerId) {
          return Promise.resolve([{ followerId: 'named-follower' }]);
        }
        return Promise.resolve([{ followingId: 'username-only' }]);
      });
    const postLikeFindMany = jest
      .fn<() => Promise<Array<{ userId: string }>>>()
      .mockResolvedValue([]);

    const prisma = {
      user: { findMany: userFindMany },
      follow: { findMany: followFindMany },
      postLike: { findMany: postLikeFindMany },
    } as unknown as PrismaService;

    const repo = new RecommendationsRepository(prisma);
    const result = await repo.listCandidateUsers(
      viewerId,
      new Set(['followed-1']),
      new Set(),
      100,
    );

    expect(userFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { notIn: [viewerId, 'followed-1'] },
          OR: [{ displayName: { not: null } }, { username: { not: null } }],
        },
      }),
    );
    expect(result.map((u) => u.id)).toEqual([
      'named-follower',
      'username-only',
    ]);
    expect(result[0]?.followsViewer).toBe(true);
    expect(result[0]?.postsCount).toBe(4);
    expect(result[1]?.followsViewer).toBe(false);
    expect(result[1]?.mutualCount).toBe(1);
    expect(result[1]?.postsCount).toBe(0);
  });

  it('skips secondary lookups when every candidate is blank', async () => {
    const userFindMany = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([
      {
        id: 'blank-only',
        username: '  ',
        displayName: '',
        avatarUrl: null,
        bio: null,
        category: null,
        location: null,
        work: null,
        isVerified: false,
        _count: { followers: 0, posts: 0 },
      },
    ]);
    const followFindMany = jest.fn();
    const postLikeFindMany = jest.fn();

    const prisma = {
      user: { findMany: userFindMany },
      follow: { findMany: followFindMany },
      postLike: { findMany: postLikeFindMany },
    } as unknown as PrismaService;

    const repo = new RecommendationsRepository(prisma);
    const result = await repo.listCandidateUsers(
      'viewer-1',
      new Set(),
      new Set(),
      100,
    );

    expect(result).toEqual([]);
    expect(followFindMany).not.toHaveBeenCalled();
    expect(postLikeFindMany).not.toHaveBeenCalled();
  });
});
