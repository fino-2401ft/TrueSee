import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CreateStoryRequestDto,
  StoryDto,
  StoryFeedDto,
  StoryReactionRequestDto,
} from './stories.dto.js';
import {
  createStorySchema,
  mapStoryIssues,
  storyReactionSchema,
  type CreateStoryInput,
  type StoryReactionInput,
} from './stories.schemas.js';
import { StoriesService } from './stories.service.js';

@ApiTags('Stories')
@ApiBearerAuth()
@Controller('stories')
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Post()
  @ApiOperation({ summary: 'Share a photo or video for 24 hours' })
  @ApiBody({ type: CreateStoryRequestDto })
  @ApiCreatedResponse({ type: StoryDto })
  create(
    @CurrentSession() session: CurrentSessionInfo,
    @Body(new ZodValidationPipe(createStorySchema, mapStoryIssues))
    body: CreateStoryInput,
  ): Promise<StoryDto> {
    return this.stories.create(session.userId, body);
  }

  @Get()
  @ApiOperation({ summary: 'Active stories of the caller and who they follow' })
  @ApiOkResponse({ type: StoryFeedDto })
  list(@CurrentSession() session: CurrentSessionInfo): Promise<StoryFeedDto> {
    return this.stories.list(session.userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete my story' })
  @ApiNoContentResponse()
  delete(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.stories.delete(id, session.userId);
  }

  @Post(':id/view')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Record that the caller saw a story (idempotent)' })
  @ApiNoContentResponse()
  view(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.stories.markViewed(id, session.userId);
  }

  @Put(':id/reaction')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Set or replace my reaction' })
  @ApiBody({ type: StoryReactionRequestDto })
  @ApiNoContentResponse()
  react(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(storyReactionSchema)) body: StoryReactionInput,
  ): Promise<void> {
    return this.stories.react(id, session.userId, body.emoji);
  }

  @Delete(':id/reaction')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove my reaction' })
  @ApiNoContentResponse()
  removeReaction(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.stories.removeReaction(id, session.userId);
  }
}
