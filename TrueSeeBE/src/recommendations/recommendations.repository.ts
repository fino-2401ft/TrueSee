import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { PostVisibility } from '../generated/prisma/enums.js';
import type {
  Post,
  PostComment,
  PostLike,
  PostMedia,
  User,
} from '../generated/prisma/client.js';

export interface ViewerSignals {
  profile: {
    category: string | null;
    location: string | null;
    work: string | null;
  };
  followedIds: Set<string>;
  likedPostIds: Set<string>;
  commentedPostIds: Set<string>;
  sharedPostIds: Set<string>;
  authorAffinityIds: Set<string>;
  interestTexts: string[];
  interactionCount: number;
}

export interface CandidatePostRow extends Post {
  author: User;
  media: PostMedia[];
  comments: Array<PostComment & { user: User }>;
  likes: Array<Pick<PostLike, 'userId'>>;
  _count: {
    likes: number;
    comments: number;
    shares: number;
  };
  engagedUserIds: Set<string>;
}

export interface NeighborSignals {
  likedPostIds: Set<string>;
  followedIds: Set<string>;
}

export interface CandidateUserRow {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  category: string | null;
  location: string | null;
  work: string | null;
  isVerified: boolean;
  followersCount: number;
  postsCount: number;
  mutualCount: number;
  coLikedPostsCount: number;
  followsViewer: boolean;
}

@Injectable()
export class RecommendationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getViewerSignals(viewerId: string): Promise<ViewerSignals> {
    const [viewer, follows, likes, comments, shares, authored] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: viewerId },
          select: { category: true, location: true, work: true },
        }),
        this.prisma.follow.findMany({
          where: { followerId: viewerId },
          select: { followingId: true },
        }),
        this.prisma.postLike.findMany({
          where: { userId: viewerId },
          take: 100,
          orderBy: { createdAt: 'desc' },
          select: {
            postId: true,
            post: { select: { text: true, authorId: true } },
          },
        }),
        this.prisma.postComment.findMany({
          where: { userId: viewerId },
          take: 100,
          orderBy: { createdAt: 'desc' },
          select: {
            postId: true,
            post: { select: { text: true, authorId: true } },
          },
        }),
        this.prisma.postShare.findMany({
          where: { userId: viewerId },
          take: 100,
          orderBy: { createdAt: 'desc' },
          select: {
            postId: true,
            post: { select: { text: true, authorId: true } },
          },
        }),
        this.prisma.post.findMany({
          where: { authorId: viewerId },
          take: 50,
          orderBy: { createdAt: 'desc' },
          select: { text: true },
        }),
      ]);

    const followedIds = new Set(follows.map((f) => f.followingId));
    const likedPostIds = new Set(likes.map((l) => l.postId));
    const commentedPostIds = new Set(comments.map((c) => c.postId));
    const sharedPostIds = new Set(shares.map((s) => s.postId));
    const authorAffinityIds = new Set<string>();
    const interestTexts: string[] = [];

    for (const row of likes) {
      authorAffinityIds.add(row.post.authorId);
      if (row.post.text) interestTexts.push(row.post.text);
    }
    for (const row of comments) {
      authorAffinityIds.add(row.post.authorId);
      if (row.post.text) interestTexts.push(row.post.text);
    }
    for (const row of shares) {
      authorAffinityIds.add(row.post.authorId);
      if (row.post.text) interestTexts.push(row.post.text);
    }
    for (const row of authored) {
      if (row.text) interestTexts.push(row.text);
    }
    if (viewer?.category) interestTexts.push(viewer.category);
    if (viewer?.work) interestTexts.push(viewer.work);

    return {
      profile: {
        category: viewer?.category ?? null,
        location: viewer?.location ?? null,
        work: viewer?.work ?? null,
      },
      followedIds,
      likedPostIds,
      commentedPostIds,
      sharedPostIds,
      authorAffinityIds,
      interestTexts,
      interactionCount:
        followedIds.size +
        likedPostIds.size +
        commentedPostIds.size +
        sharedPostIds.size,
    };
  }

  /**
   * Fetches up to `limit` newest posts that the viewer is strictly authorized
   * to view: own posts, PUBLIC posts, or FOLLOWERS posts from followed authors.
   */
  async listPermittedCandidatePosts(
    viewerId: string,
    limit: number = 200,
  ): Promise<CandidatePostRow[]> {
    const rows = await this.prisma.post.findMany({
      where: {
        OR: [
          { authorId: viewerId },
          { visibility: PostVisibility.PUBLIC },
          {
            visibility: PostVisibility.FOLLOWERS,
            author: {
              followers: {
                some: { followerId: viewerId },
              },
            },
          },
        ],
      },
      take: limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        author: true,
        media: { orderBy: { createdAt: 'asc' } },
        comments: {
          take: 3,
          orderBy: { createdAt: 'desc' },
          include: { user: true },
        },
        likes: {
          take: 50,
          orderBy: { createdAt: 'desc' },
          select: { userId: true },
        },
        _count: {
          select: { likes: true, comments: true, shares: true },
        },
      },
    });

    if (rows.length === 0) return [];

    // Query the viewer's own likes separately so posts with >50 likes never
    // report a false isLikedByMe=false when the viewer falls outside the sample.
    const viewerLikes = await this.prisma.postLike.findMany({
      where: {
        userId: viewerId,
        postId: { in: rows.map((r) => r.id) },
      },
      select: { postId: true },
    });
    const viewerLikedPostIds = new Set(viewerLikes.map((l) => l.postId));

    return rows.map((row) => ({
      ...row,
      likes: viewerLikedPostIds.has(row.id) ? [{ userId: viewerId }] : [],
      engagedUserIds: new Set(
        row.likes
          .map((l) => l.userId)
          .concat(row.comments.map((c) => c.userId))
          .filter((uid) => uid !== viewerId),
      ),
    }));
  }

  async getNeighborInteractions(
    neighborIds: string[],
  ): Promise<Map<string, NeighborSignals>> {
    const result = new Map<string, NeighborSignals>();
    if (neighborIds.length === 0) return result;
    const bounded = neighborIds.slice(0, 100);

    const [likes, follows] = await Promise.all([
      this.prisma.postLike.findMany({
        where: { userId: { in: bounded } },
        select: { userId: true, postId: true },
      }),
      this.prisma.follow.findMany({
        where: { followerId: { in: bounded } },
        select: { followerId: true, followingId: true },
      }),
    ]);

    for (const id of bounded) {
      result.set(id, { likedPostIds: new Set(), followedIds: new Set() });
    }
    for (const l of likes) {
      result.get(l.userId)?.likedPostIds.add(l.postId);
    }
    for (const f of follows) {
      result.get(f.followerId)?.followedIds.add(f.followingId);
    }
    return result;
  }

  async listCandidateUsers(
    viewerId: string,
    followedIds: ReadonlySet<string>,
    viewerLikedPostIds: ReadonlySet<string>,
    limit: number = 100,
  ): Promise<CandidateUserRow[]> {
    const excludeIds = [viewerId, ...followedIds];
    const users = await this.prisma.user.findMany({
      where: {
        id: { notIn: excludeIds },
        OR: [{ displayName: { not: null } }, { username: { not: null } }],
      },
      take: limit,
      orderBy: [{ createdAt: 'desc' }],
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        category: true,
        location: true,
        work: true,
        isVerified: true,
        _count: {
          select: { followers: true, posts: true },
        },
      },
    });

    const namedUsers = users.filter(
      (u) => Boolean(u.displayName?.trim()) || Boolean(u.username?.trim()),
    );
    if (namedUsers.length === 0) return [];
    const candidateIds = namedUsers.map((u) => u.id);

    const [mutualRows, coLikeRows, followsViewerRows] = await Promise.all([
      followedIds.size > 0
        ? this.prisma.follow.findMany({
            where: {
              followerId: { in: [...followedIds] },
              followingId: { in: candidateIds },
            },
            select: { followingId: true },
          })
        : Promise.resolve([]),
      viewerLikedPostIds.size > 0
        ? this.prisma.postLike.findMany({
            where: {
              userId: { in: candidateIds },
              postId: { in: [...viewerLikedPostIds] },
            },
            select: { userId: true },
          })
        : Promise.resolve([]),
      this.prisma.follow.findMany({
        where: {
          followerId: { in: candidateIds },
          followingId: viewerId,
        },
        select: { followerId: true },
      }),
    ]);

    const mutualCounts = new Map<string, number>();
    for (const r of mutualRows) {
      mutualCounts.set(
        r.followingId,
        (mutualCounts.get(r.followingId) ?? 0) + 1,
      );
    }
    const coLikeCounts = new Map<string, number>();
    for (const r of coLikeRows) {
      coLikeCounts.set(r.userId, (coLikeCounts.get(r.userId) ?? 0) + 1);
    }
    const followsViewerSet = new Set(
      followsViewerRows.map((r) => r.followerId),
    );

    return namedUsers.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      bio: u.bio,
      category: u.category,
      location: u.location,
      work: u.work,
      isVerified: u.isVerified,
      followersCount: u._count.followers,
      postsCount: u._count.posts,
      mutualCount: mutualCounts.get(u.id) ?? 0,
      coLikedPostsCount: coLikeCounts.get(u.id) ?? 0,
      followsViewer: followsViewerSet.has(u.id),
    }));
  }
}
