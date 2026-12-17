import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PushService } from '../notifications/push.service.js';
import { NotificationType } from '../generated/prisma/enums.js';
import type {
  CommentListDto,
  FeedPageDto,
  PostCommentDto,
  PostDto,
} from './posts.dto.js';
import type {
  CommentInput,
  CreatePostInput,
  FeedQueryInput,
  UpdateCommentInput,
  UpdatePostInput,
} from './posts.schemas.js';
import {
  PostsRepository,
  type CommentRow,
  type PostFeedRow,
} from './posts.repository.js';

export interface ProfileShareItemDto {
  shareId: string;
  sharedAt: string;
  sharerId: string;
  available: boolean;
  post: PostDto | null;
  unavailableReason?: 'NOT_FOUND' | 'FORBIDDEN';
}

export interface ProfileSharePageDto {
  items: ProfileShareItemDto[];
  nextCursor: string | null;
}

@Injectable()
export class PostsService {
  constructor(
    private readonly repository: PostsRepository,
    private readonly notifications: NotificationsService,
    @Optional() private readonly push?: PushService,
  ) {}

  private mapComment(row: CommentRow): PostCommentDto {
    return {
      id: row.id,
      userId: row.userId,
      parentId: row.parentId,
      username: row.user.username,
      displayName: row.user.displayName,
      avatarUrl: row.user.avatarUrl,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapPost(row: PostFeedRow): PostDto {
    return {
      id: row.id,
      clientPostId: row.clientPostId,
      text: row.text,
      visibility: row.visibility,
      author: {
        id: row.author.id,
        username: row.author.username,
        displayName: row.author.displayName,
        avatarUrl: row.author.avatarUrl,
        isVerified: row.author.isVerified,
      },
      media: row.media.map((m) => ({
        id: m.id,
        mediaType: m.mediaType,
        url: m.url,
        durationSeconds: m.durationSeconds,
      })),
      likesCount: row._count.likes + row.engagementBoostLikes,
      commentsCount: row._count.comments + row.engagementBoostComments,
      sharesCount: row._count.shares + row.engagementBoostShares,
      isLikedByMe: row.likes.length > 0,
      recentComments: row.comments.map((c) => this.mapComment(c)),
      createdAt: row.createdAt.toISOString(),
    };
  }

  private assertVideoMedia(input: CreatePostInput): void {
    for (const m of input.media ?? []) {
      if (m.mediaType !== 'VIDEO') continue;
      if (m.durationSeconds == null) {
        throw new AppError(
          ErrorCode.VIDEO_DURATION_MISSING,
          HttpStatus.UNPROCESSABLE_ENTITY,
          'Video duration is required',
        );
      }
      if (m.durationSeconds > 30) {
        throw new AppError(
          ErrorCode.VIDEO_DURATION_EXCEEDED,
          HttpStatus.UNPROCESSABLE_ENTITY,
          'Video must be 30 seconds or less',
        );
      }
    }
  }

  private toCreateDto(
    created: Awaited<ReturnType<PostsRepository['createPost']>>,
  ): PostDto {
    return {
      id: created.id,
      clientPostId: created.clientPostId,
      text: created.text,
      visibility: created.visibility,
      author: {
        id: created.author.id,
        username: created.author.username,
        displayName: created.author.displayName,
        avatarUrl: created.author.avatarUrl,
        isVerified: created.author.isVerified,
      },
      media: created.media.map((m) => ({
        id: m.id,
        mediaType: m.mediaType,
        url: m.url,
        durationSeconds: m.durationSeconds,
      })),
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isLikedByMe: false,
      recentComments: [],
      createdAt: created.createdAt.toISOString(),
    };
  }

  async createPost(userId: string, input: CreatePostInput): Promise<PostDto> {
    this.assertVideoMedia(input);
    const existing = await this.repository.findByClientPostId(
      userId,
      input.clientPostId,
    );
    if (existing) return this.toCreateDto(existing);
    const created = await this.repository.createPost(userId, input);
    return this.toCreateDto(created);
  }

  async updatePost(
    postId: string,
    userId: string,
    input: UpdatePostInput,
  ): Promise<PostDto> {
    const post = await this.ensureExists(postId);
    if (post.authorId !== userId) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only the author can edit',
      );
    }
    await this.repository.updatePost(postId, {
      text: input.text,
      visibility: input.visibility,
    });
    return this.getPost(postId, userId);
  }

  async deletePost(postId: string, userId: string): Promise<void> {
    const post = await this.ensureExists(postId);
    if (post.authorId !== userId) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only the author can delete',
      );
    }
    await this.repository.deletePost(postId);
  }

  /** With `authorId`, only what that person posted and the viewer may see. */
  async getFeed(
    userId: string,
    query: FeedQueryInput,
    authorId?: string,
  ): Promise<FeedPageDto> {
    const rows = await this.repository.feed(
      userId,
      query.limit,
      query.cursor,
      authorId,
    );
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit).map((row) => this.mapPost(row));
    return {
      items: page,
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  async getPost(postId: string, viewerId: string): Promise<PostDto> {
    const row = await this.repository.findPostFeedRow(postId, viewerId);
    if (!row) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Post not found',
      );
    }
    const allowed = await this.repository.viewerCanSeePost(row, viewerId);
    if (!allowed) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Post is not visible',
      );
    }
    return this.mapPost(row);
  }

  async like(postId: string, userId: string): Promise<void> {
    const post = await this.ensureExists(postId);
    const existing = await this.repository.findLike(postId, userId);
    await this.repository.like(postId, userId);
    if (!existing) {
      await this.notifications.createSocialNotification({
        recipientId: post.authorId,
        actorId: userId,
        type: NotificationType.LIKE,
        postId,
      });
      void this.push?.notify({
        kind: 'LIKE',
        recipientId: post.authorId,
        actorId: userId,
        postId,
        title: 'New like',
        body: 'Someone liked your post',
      });
    }
  }

  async unlike(postId: string, userId: string): Promise<void> {
    await this.ensureExists(postId);
    await this.repository.unlike(postId, userId);
  }

  async comment(
    postId: string,
    userId: string,
    input: CommentInput,
  ): Promise<PostCommentDto> {
    const post = await this.ensureExists(postId);
    const allowed = await this.repository.viewerCanSeePost(post, userId);
    if (!allowed) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Post is not visible',
      );
    }
    if (input.parentId) {
      const parent = await this.repository.findCommentById(input.parentId);
      if (!parent || parent.postId !== postId) {
        throw new AppError(
          ErrorCode.NOT_FOUND,
          HttpStatus.NOT_FOUND,
          'Parent comment not found',
        );
      }
    }
    const row = await this.repository.comment(
      postId,
      userId,
      input.content,
      input.parentId,
    );
    await this.notifications.createSocialNotification({
      recipientId: post.authorId,
      actorId: userId,
      type: NotificationType.COMMENT,
      postId,
      commentId: row.id,
      previewText: input.content,
    });
    void this.push?.notify({
      kind: 'COMMENT',
      recipientId: post.authorId,
      actorId: userId,
      postId,
      title: 'New comment',
      body: 'Someone commented on your post',
    });
    return this.mapComment(row);
  }

  async updateComment(
    commentId: string,
    userId: string,
    input: UpdateCommentInput,
  ): Promise<PostCommentDto> {
    const comment = await this.repository.findCommentById(commentId);
    if (!comment) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Comment not found',
      );
    }
    if (comment.userId !== userId) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only the author can edit',
      );
    }
    const post = await this.ensureExists(comment.postId);
    const allowed = await this.repository.viewerCanSeePost(post, userId);
    if (!allowed) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Post is not visible',
      );
    }
    const row = await this.repository.updateComment(commentId, input.content);
    return this.mapComment(row);
  }

  async deleteComment(commentId: string, userId: string): Promise<void> {
    const comment = await this.repository.findCommentById(commentId);
    if (!comment) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Comment not found',
      );
    }
    if (comment.userId !== userId) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Only the author can delete',
      );
    }
    const post = await this.ensureExists(comment.postId);
    const allowed = await this.repository.viewerCanSeePost(post, userId);
    if (!allowed) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Post is not visible',
      );
    }
    await this.repository.deleteComment(commentId);
  }

  async listComments(postId: string): Promise<CommentListDto> {
    await this.ensureExists(postId);
    const rows = await this.repository.listComments(postId);
    return { items: rows.map((row) => this.mapComment(row)) };
  }

  async share(postId: string, userId: string): Promise<void> {
    const post = await this.ensureExists(postId);
    const allowed = await this.repository.viewerCanSeePost(post, userId);
    if (!allowed) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Post is not visible',
      );
    }
    const result = await this.repository.share(postId, userId);
    if (result.created) {
      await this.notifications.createSocialNotification({
        recipientId: post.authorId,
        actorId: userId,
        type: NotificationType.SHARE,
        postId,
      });
    }
  }

  async listSharesForUser(
    sharerId: string,
    viewerId: string,
    query: { cursor?: string; limit: number },
  ): Promise<ProfileSharePageDto> {
    const rows = await this.repository.listSharesByUser({
      sharerId,
      viewerId,
      limitPlusOne: query.limit + 1,
      cursor: query.cursor,
    });
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    const items: ProfileShareItemDto[] = [];
    for (const row of page) {
      if (!row.post) {
        items.push({
          shareId: row.id,
          sharedAt: row.createdAt.toISOString(),
          sharerId: row.userId,
          available: false,
          post: null,
          unavailableReason: 'NOT_FOUND',
        });
        continue;
      }
      const allowed = await this.repository.viewerCanSeePost(
        row.post,
        viewerId,
      );
      if (!allowed) {
        items.push({
          shareId: row.id,
          sharedAt: row.createdAt.toISOString(),
          sharerId: row.userId,
          available: false,
          post: null,
          unavailableReason: 'FORBIDDEN',
        });
        continue;
      }
      items.push({
        shareId: row.id,
        sharedAt: row.createdAt.toISOString(),
        sharerId: row.userId,
        available: true,
        post: this.mapPost(row.post),
      });
    }
    return {
      items,
      nextCursor: hasMore ? (items[items.length - 1]?.shareId ?? null) : null,
    };
  }

  private async ensureExists(
    postId: string,
  ): Promise<import('../generated/prisma/client.js').Post> {
    const found = await this.repository.findPostById(postId);
    if (!found) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Post not found',
      );
    }
    return found;
  }
}
