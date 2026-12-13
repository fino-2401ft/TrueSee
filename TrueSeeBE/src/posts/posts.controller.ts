import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CommentListDto,
  CommentRequestDto,
  CreatePostRequestDto,
  FeedPageDto,
  PostCommentDto,
  PostDto,
} from './posts.dto.js';
import { PostsService } from './posts.service.js';
import {
  commentSchema,
  createPostSchema,
  feedQuerySchema,
  mapPostIssues,
  updatePostSchema,
  type CommentInput,
  type CreatePostInput,
  type FeedQueryInput,
  type UpdatePostInput,
} from './posts.schemas.js';

@ApiTags('Posts')
@ApiBearerAuth()
@Controller('posts')
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a post (text + optional media)' })
  @ApiBody({ type: CreatePostRequestDto })
  @ApiCreatedResponse({ type: PostDto })
  createPost(
    @CurrentSession() session: CurrentSessionInfo,
    @Body(new ZodValidationPipe(createPostSchema, mapPostIssues))
    body: CreatePostInput,
  ): Promise<PostDto> {
    return this.posts.createPost(session.userId, body);
  }

  @Get('feed')
  @ApiOperation({ summary: 'Get feed with visibility filtering' })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOkResponse({ type: FeedPageDto })
  feed(
    @CurrentSession() session: CurrentSessionInfo,
    @Query(new ZodValidationPipe(feedQuerySchema, mapPostIssues))
    query: FeedQueryInput,
  ): Promise<FeedPageDto> {
    return this.posts.getFeed(session.userId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single post if the caller may view it' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: PostDto })
  getPost(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PostDto> {
    return this.posts.getPost(id, session.userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update own post text and/or visibility' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: PostDto })
  updatePost(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updatePostSchema, mapPostIssues))
    body: UpdatePostInput,
  ): Promise<PostDto> {
    return this.posts.updatePost(id, session.userId, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete own post' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deletePost(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.posts.deletePost(id, session.userId);
  }

  @Post(':id/like')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Like a post (idempotent)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async like(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.posts.like(id, session.userId);
  }

  @Delete(':id/like')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unlike a post (idempotent)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async unlike(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.posts.unlike(id, session.userId);
  }

  @Get(':id/comments')
  @ApiOperation({ summary: 'List comments for a post' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CommentListDto })
  listComments(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CommentListDto> {
    return this.posts.listComments(id);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add a comment to a post' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiBody({ type: CommentRequestDto })
  @ApiCreatedResponse({ type: PostCommentDto })
  comment(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(commentSchema, mapPostIssues))
    body: CommentInput,
  ): Promise<PostCommentDto> {
    return this.posts.comment(id, session.userId, body);
  }

  @Post(':id/share')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Share a post (records share event)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async share(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.posts.share(id, session.userId);
  }
}
