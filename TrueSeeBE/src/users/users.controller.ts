import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import {
  followListQuerySchema,
  mapFollowListQueryIssues,
  type FollowListQueryInput,
} from '../follows/follows.schemas.js';
import { FeedPageDto } from '../posts/posts.dto.js';
import {
  feedQuerySchema,
  mapPostIssues,
  type FeedQueryInput,
} from '../posts/posts.schemas.js';
import { PublicProfileDto } from './users.dto.js';
import {
  mapPatchProfileIssues,
  mapSearchUsersIssues,
  patchProfileSchema,
  searchUsersQuerySchema,
  type PatchProfileInput,
  type SearchUsersQueryInput,
} from './users.schemas.js';
import { UsersService, type UserSearchPage } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch('me')
  @ApiOperation({ summary: 'Update own profile (partial)' })
  @ApiOkResponse({ type: PublicProfileDto })
  updateMe(
    @CurrentSession() session: CurrentSessionInfo,
    @Body(new ZodValidationPipe(patchProfileSchema, mapPatchProfileIssues))
    body: PatchProfileInput,
  ): Promise<PublicProfileDto> {
    return this.users.updateMe(session.userId, body);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search users by username or display name' })
  @ApiQuery({ name: 'q', required: true })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false })
  search(
    @CurrentSession() _session: CurrentSessionInfo,
    @Query(new ZodValidationPipe(searchUsersQuerySchema, mapSearchUsersIssues))
    query: SearchUsersQueryInput,
  ): Promise<UserSearchPage> {
    return this.users.searchUsers(query);
  }

  @Get(':id/posts')
  @ApiOperation({ summary: 'Posts of a user that the caller may see' })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOkResponse({ type: FeedPageDto })
  listPosts(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(feedQuerySchema, mapPostIssues))
    query: FeedQueryInput,
  ): Promise<FeedPageDto> {
    return this.users.listPosts(id, session.userId, query);
  }

  @Get(':id/shares')
  @ApiOperation({ summary: 'List posts shared onto a user profile' })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false })
  listShares(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(
      new ZodValidationPipe(followListQuerySchema, mapFollowListQueryIssues),
    )
    query: FollowListQueryInput,
  ): ReturnType<UsersService['listShares']> {
    return this.users.listShares(id, session.userId, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get profile by user id',
    description:
      'Returns public presentation fields only. No email, password, or account-level privacy field.',
  })
  @ApiOkResponse({ type: PublicProfileDto })
  getById(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PublicProfileDto> {
    return this.users.getById(id, session.userId);
  }
}
