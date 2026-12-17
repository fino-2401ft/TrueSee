import {
  Body,
  Controller,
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
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ChatGateway } from '../realtime/chat.gateway.js';
import { CallDto, CallPageDto, CallTokenDto } from './calls.dto.js';
import {
  callListQuerySchema,
  mapCallIssues,
  startCallSchema,
  type CallListQueryInput,
  type StartCallInput,
} from './calls.schemas.js';
import { CallsService } from './calls.service.js';

@ApiTags('Calls')
@ApiBearerAuth()
@Controller('calls')
export class CallsController {
  constructor(
    private readonly calls: CallsService,
    private readonly chatGateway: ChatGateway,
  ) {}

  private emit = (event: string, userId: string, payload: unknown): void => {
    this.chatGateway.emitToUser(userId, event, payload);
  };

  @Post()
  @ApiOperation({ summary: 'Start a 1-1 voice or video call' })
  @ApiOkResponse({ type: CallTokenDto })
  start(
    @CurrentSession() session: CurrentSessionInfo,
    @Body(new ZodValidationPipe(startCallSchema, mapCallIssues))
    body: StartCallInput,
  ): Promise<CallTokenDto> {
    return this.calls.start(session.userId, body, this.emit, (userId) =>
      this.chatGateway.isUserConnected(userId),
    );
  }

  @Get()
  @ApiOperation({
    summary: 'List call history for one DIRECT conversation',
    description: 'conversationId is required (per-DM history).',
  })
  @ApiOkResponse({ type: CallPageDto })
  list(
    @CurrentSession() session: CurrentSessionInfo,
    @Query(new ZodValidationPipe(callListQuerySchema, mapCallIssues))
    query: CallListQueryInput,
  ): Promise<CallPageDto> {
    return this.calls.list(session.userId, query);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Accept an incoming call' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CallTokenDto })
  accept(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CallTokenDto> {
    return this.calls.accept(session.userId, id, this.emit);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject an incoming call' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CallDto })
  reject(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CallDto> {
    return this.calls.reject(session.userId, id, this.emit);
  }

  @Post(':id/end')
  @ApiOperation({ summary: 'End or cancel a call' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CallDto })
  end(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CallDto> {
    return this.calls.end(session.userId, id, this.emit);
  }

  @Post(':id/connected')
  @ApiOperation({ summary: 'Mark call as connected after LiveKit join' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CallDto })
  connected(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CallDto> {
    return this.calls.markConnected(session.userId, id);
  }

  @Get(':id/token')
  @ApiOperation({ summary: 'Refresh LiveKit token for an active call' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CallTokenDto })
  token(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CallTokenDto> {
    return this.calls.getToken(session.userId, id);
  }
}
