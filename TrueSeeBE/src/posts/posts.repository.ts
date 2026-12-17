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
import type { CreatePostInput } from './posts.schemas.js';

export interface PostFeedRow extends Post {
  author: User;
  media: PostMedia[];
  comments: Array<PostComment & { user: User }>;
  likes: Pick<PostLike, 'userId'>[];
  _count: {
    likes: number;
    comments: number;
    shares: number;
  };
}

export type CommentRow = PostComment & { user: User };

@Injectable()
export class PostsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByClientPostId(
    authorId: string,
    clientPostId: string,
  ): Promise<(Post & { author: User; media: PostMedia[] }) | null> {
    return this.prisma.post.findUnique({
      where: { authorId_clientPostId: { authorId, clientPostId } },
      include: { author: true, media: true },
    });
  }

  createPost(
    authorId: string,
    input: CreatePostInput,
  ): Promise<Post & { author: User; media: PostMedia[] }> {
    return this.prisma.post.create({
      data: {
        authorId,
        clientPostId: input.clientPostId,
        text: input.text.trim(),
        visibility: input.visibility,
        media: {
          create: (input.media ?? []).map((m) => ({
            mediaType: m.mediaType,
            url: m.url,
            durationSeconds: m.durationSeconds ?? null,
          })),
        },
      },
      include: {
        author: true,
        media: true,
      },
    });
  }

  updatePost(
    postId: string,
    data: { text?: string; visibility?: 'PUBLIC' | 'FOLLOWERS' },
  ): Promise<Post & { author: User; media: PostMedia[] }> {
    return this.prisma.post.update({
      where: { id: postId },
      data: {
        ...(data.text !== undefined ? { text: data.text.trim() } : {}),
        ...(data.visibility !== undefined
          ? { visibility: data.visibility }
          : {}),
      },
      include: { author: true, media: true },
    });
  }

  deletePost(postId: string): Promise<Post> {
    return this.prisma.post.delete({ where: { id: postId } });
  }

  updateComment(commentId: string, content: string): Promise<CommentRow> {
    return this.prisma.postComment.update({
      where: { id: commentId },
      data: { content },
      include: { user: true },
    });
  }

  deleteComment(commentId: string): Promise<PostComment> {
    return this.prisma.postComment.delete({ where: { id: commentId } });
  }

  async feed(
    viewerId: string,
    limit: number,
    cursor?: string,
    authorId?: string,
  ): Promise<PostFeedRow[]> {
    const rows = await this.prisma.post.findMany({
      where: {
        ...(authorId ? { authorId } : {}),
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
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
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
          where: { userId: viewerId },
          select: { userId: true },
        },
        _count: {
          select: { likes: true, comments: true, shares: true },
        },
      },
    });
    return rows;
  }

  findLike(postId: string, userId: string): Promise<PostLike | null> {
    return this.prisma.postLike.findUnique({
      where: { postId_userId: { postId, userId } },
    });
  }

  like(postId: string, userId: string): Promise<PostLike> {
    return this.prisma.postLike.upsert({
      where: { postId_userId: { postId, userId } },
      update: {},
      create: { postId, userId },
    });
  }

  unlike(postId: string, userId: string): Promise<{ count: number }> {
    return this.prisma.postLike.deleteMany({ where: { postId, userId } });
  }

  comment(
    postId: string,
    userId: string,
    content: string,
    parentId?: string,
  ): Promise<CommentRow> {
    return this.prisma.postComment.create({
      data: { postId, userId, content, parentId: parentId ?? null },
      include: { user: true },
    });
  }

  listComments(postId: string, limit = 50): Promise<CommentRow[]> {
    return this.prisma.postComment.findMany({
      where: { postId },
      take: limit,
      orderBy: { createdAt: 'asc' },
      include: { user: true },
    });
  }

  findShare(postId: string, userId: string): Promise<{ id: string } | null> {
    return this.prisma.postShare.findUnique({
      where: { postId_userId: { postId, userId } },
      select: { id: true },
    });
  }

  share(
    postId: string,
    userId: string,
  ): Promise<{ id: string; created: boolean }> {
    return this.prisma.postShare
      .create({ data: { postId, userId }, select: { id: true } })
      .then((row) => ({ id: row.id, created: true }))
      .catch(async (err: { code?: string }) => {
        if (err?.code === 'P2002') {
          const existing = await this.findShare(postId, userId);
          return { id: existing?.id ?? '', created: false };
        }
        throw err;
      });
  }

  findPostById(postId: string): Promise<Post | null> {
    return this.prisma.post.findUnique({ where: { id: postId } });
  }

  findPostFeedRow(
    postId: string,
    viewerId: string,
  ): Promise<PostFeedRow | null> {
    return this.prisma.post.findUnique({
      where: { id: postId },
      include: {
        author: true,
        media: { orderBy: { createdAt: 'asc' } },
        comments: {
          take: 3,
          orderBy: { createdAt: 'desc' },
          include: { user: true },
        },
        likes: {
          where: { userId: viewerId },
          select: { userId: true },
        },
        _count: {
          select: { likes: true, comments: true, shares: true },
        },
      },
    });
  }

  async viewerCanSeePost(post: Post, viewerId: string): Promise<boolean> {
    if (post.authorId === viewerId) return true;
    if (post.visibility === PostVisibility.PUBLIC) return true;
    if (post.visibility === PostVisibility.FOLLOWERS) {
      const edge = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: post.authorId,
          },
        },
      });
      return edge != null;
    }
    return false;
  }

  listSharesByUser(input: {
    sharerId: string;
    viewerId: string;
    limitPlusOne: number;
    cursor?: string;
  }): Promise<
    Array<{
      id: string;
      createdAt: Date;
      userId: string;
      post: PostFeedRow | null;
    }>
  > {
    return this.prisma.postShare
      .findMany({
        where: { userId: input.sharerId },
        ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
        take: input.limitPlusOne,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          post: {
            include: {
              author: true,
              media: { orderBy: { createdAt: 'asc' } },
              comments: {
                take: 3,
                orderBy: { createdAt: 'desc' },
                include: { user: true },
              },
              likes: {
                where: { userId: input.viewerId },
                select: { userId: true },
              },
              _count: {
                select: { likes: true, comments: true, shares: true },
              },
            },
          },
        },
      })
      .then((rows) =>
        rows.map((row) => ({
          id: row.id,
          createdAt: row.createdAt,
          userId: row.userId,
          post: row.post,
        })),
      );
  }

  findCommentById(commentId: string): Promise<PostComment | null> {
    return this.prisma.postComment.findUnique({ where: { id: commentId } });
  }
}
