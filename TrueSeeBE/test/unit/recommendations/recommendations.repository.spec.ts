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
