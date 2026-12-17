import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { MessageDto, MessagePageDto } from './messages.dto.js';
import {
  mapMessageIssues,
  messageListQuerySchema,
  messageSyncQuerySchema,
  sendMessageSchema,
  type MessageListQueryInput,
  type MessageSyncQueryInput,
  type SendMessageInput,
} from './messages.schemas.js';
import { MessagesService } from './messages.service.js';

@ApiTags('Messages')
@ApiBearerAuth()
@Controller()
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'List messages in a conversation' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: MessagePageDto })
  list(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(messageListQuerySchema, mapMessageIssues))
    query: MessageListQueryInput,
  ): Promise<MessagePageDto> {
    return this.messages.list(session.userId, id, query);
  }

  @Post('conversations/:id/messages')
  @ApiOperation({ summary: 'Send a message (idempotent)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async send(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(sendMessageSchema, mapMessageIssues))
    body: SendMessageInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MessageDto> {
    const result = await this.messages.send(session.userId, id, body);
    res.status(result.status);
    return result.body;
  }

  @Get('messages/sync')
  @ApiOperation({ summary: 'Cursor sync messages after reconnect' })
  @ApiOkResponse({ type: MessagePageDto })
  sync(
    @CurrentSession() session: CurrentSessionInfo,
    @Query(new ZodValidationPipe(messageSyncQuerySchema, mapMessageIssues))
    query: MessageSyncQueryInput,
  ): Promise<MessagePageDto> {
    return this.messages.sync(session.userId, query);
  }

  @Post('messages/:id/delivered')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ack message delivery' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async delivered(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.messages.ackDelivered(session.userId, id);
  }
}
