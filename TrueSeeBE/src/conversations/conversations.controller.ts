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
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  ConversationPageDto,
  ConversationSummaryDto,
} from './conversations.dto.js';
import {
  addMembersSchema,
  conversationListQuerySchema,
  createConversationSchema,
  mapConversationIssues,
  markReadSchema,
  patchConversationSchema,
  transferOwnershipSchema,
  type AddMembersInput,
  type ConversationListQueryInput,
  type CreateConversationInput,
  type MarkReadInput,
  type PatchConversationInput,
  type TransferOwnershipInput,
} from './conversations.schemas.js';
import { ConversationsService } from './conversations.service.js';

@ApiTags('Conversations')
@ApiBearerAuth()
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  @ApiOperation({ summary: 'List conversations for the caller' })
  @ApiOkResponse({ type: ConversationPageDto })
  list(
    @CurrentSession() session: CurrentSessionInfo,
    @Query(
      new ZodValidationPipe(conversationListQuerySchema, mapConversationIssues),
    )
    query: ConversationListQueryInput,
  ): Promise<ConversationPageDto> {
    return this.conversations.list(session.userId, query);
  }

  @Get('eligible-peers')
  @ApiOperation({ summary: 'List users eligible for a new direct chat' })
  eligiblePeers(@CurrentSession() session: CurrentSessionInfo): Promise<
    {
      id: string;
      username: string | null;
      displayName: string | null;
      avatarUrl: string | null;
    }[]
  > {
    return this.conversations.listEligiblePeers(session.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create direct or group conversation' })
  async create(
    @CurrentSession() session: CurrentSessionInfo,
    @Body(
      new ZodValidationPipe(createConversationSchema, mapConversationIssues),
    )
    body: CreateConversationInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ConversationSummaryDto> {
    const result = await this.conversations.create(session.userId, body);
    res.status(result.status);
    return result.body;
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get conversation detail' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: ConversationSummaryDto })
  get(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ConversationSummaryDto> {
    return this.conversations.get(session.userId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename group' })
  @ApiParam({ name: 'id', format: 'uuid' })
  patch(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(patchConversationSchema, mapConversationIssues))
    body: PatchConversationInput,
  ): Promise<ConversationSummaryDto> {
    return this.conversations.patch(session.userId, id, body);
  }

  @Post(':id/members')
  @ApiOperation({ summary: 'Add group members' })
  @ApiParam({ name: 'id', format: 'uuid' })
  addMembers(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(addMembersSchema, mapConversationIssues))
    body: AddMembersInput,
  ): Promise<ConversationSummaryDto> {
    return this.conversations.addMembers(session.userId, id, body);
  }

  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove member or leave' })
  removeMember(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    return this.conversations.removeOrLeave(session.userId, id, userId);
  }

  @Post(':id/transfer-ownership')
  @ApiOperation({ summary: 'Transfer group ownership' })
  transfer(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(transferOwnershipSchema, mapConversationIssues))
    body: TransferOwnershipInput,
  ): Promise<ConversationSummaryDto> {
    return this.conversations.transferOwnership(session.userId, id, body);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark conversation read' })
  markRead(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(markReadSchema, mapConversationIssues))
    body: MarkReadInput,
  ): Promise<void> {
    return this.conversations.markRead(session.userId, id, body);
  }
}
