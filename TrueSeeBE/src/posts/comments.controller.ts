import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PostCommentDto } from './posts.dto.js';
import { PostsService } from './posts.service.js';
import {
  mapPostIssues,
  updateCommentSchema,
  type UpdateCommentInput,
} from './posts.schemas.js';

@ApiTags('Comments')
@ApiBearerAuth()
@Controller('comments')
export class CommentsController {
  constructor(private readonly posts: PostsService) {}

  @Patch(':id')
  @ApiOperation({ summary: 'Edit own comment' })
  @ApiOkResponse({ type: PostCommentDto })
  update(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCommentSchema, mapPostIssues))
    body: UpdateCommentInput,
  ): Promise<PostCommentDto> {
    return this.posts.updateComment(id, session.userId, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete own comment' })
  async remove(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.posts.deleteComment(id, session.userId);
  }
}
