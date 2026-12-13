import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
import { NotificationPageDto } from './notifications.dto.js';
import {
  mapNotificationIssues,
  notificationListQuerySchema,
  type NotificationListQueryInput,
} from './notifications.schemas.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List in-app notifications for the caller' })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'unreadOnly', required: false })
  @ApiOkResponse({ type: NotificationPageDto })
  list(
    @CurrentSession() session: CurrentSessionInfo,
    @Query(
      new ZodValidationPipe(notificationListQuerySchema, mapNotificationIssues),
    )
    query: NotificationListQueryInput,
  ): Promise<NotificationPageDto> {
    return this.notifications.list(session.userId, query);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllRead(@CurrentSession() session: CurrentSessionInfo): Promise<void> {
    return this.notifications.markAllRead(session.userId);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark one notification as read' })
  @ApiParam({ name: 'id', format: 'uuid' })
  markRead(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.notifications.markRead(session.userId, id);
  }
}
