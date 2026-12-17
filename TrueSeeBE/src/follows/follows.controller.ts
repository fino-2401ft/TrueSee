import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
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
import { FollowActionResponseDto, FollowListPageDto } from './follows.dto.js';
import { FollowsService } from './follows.service.js';
import {
  followListQuerySchema,
  mapFollowListQueryIssues,
  type FollowListQueryInput,
} from './follows.schemas.js';

@ApiTags('Follows')
@ApiBearerAuth()
@Controller('users/:id')
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}

  @Post('follow')
  @ApiOperation({ summary: 'Follow a user (idempotent)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: FollowActionResponseDto })
  follow(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FollowActionResponseDto> {
    return this.follows.follow(session.userId, id);
  }

  @Delete('follow')
  @ApiOperation({ summary: 'Unfollow a user (idempotent)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: FollowActionResponseDto })
  unfollow(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FollowActionResponseDto> {
    return this.follows.unfollow(session.userId, id);
  }

  @Get('followers')
  @ApiOperation({ summary: 'List followers by cursor' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false, minimum: 1, maximum: 50 })
  @ApiOkResponse({ type: FollowListPageDto })
  listFollowers(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(
      new ZodValidationPipe(followListQuerySchema, mapFollowListQueryIssues),
    )
    query: FollowListQueryInput,
  ): Promise<FollowListPageDto> {
    return this.follows.listFollowers(session.userId, id, query);
  }

  @Get('following')
  @ApiOperation({ summary: 'List following by cursor' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false, minimum: 1, maximum: 50 })
  @ApiOkResponse({ type: FollowListPageDto })
  listFollowing(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(
      new ZodValidationPipe(followListQuerySchema, mapFollowListQueryIssues),
    )
    query: FollowListQueryInput,
  ): Promise<FollowListPageDto> {
    return this.follows.listFollowing(session.userId, id, query);
  }
}
