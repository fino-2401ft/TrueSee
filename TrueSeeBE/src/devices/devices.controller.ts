import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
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
import { DevicesService, type DevicePushTokenDto } from './devices.service.js';
import {
  mapDeviceIssues,
  registerPushTokenSchema,
  type RegisterPushTokenInput,
} from './devices.schemas.js';

@ApiTags('Devices')
@ApiBearerAuth()
@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Post('push-tokens')
  @ApiOperation({ summary: 'Register or upsert a device push token' })
  @ApiOkResponse({ description: 'Token registered' })
  register(
    @CurrentSession() session: CurrentSessionInfo,
    @Body(new ZodValidationPipe(registerPushTokenSchema, mapDeviceIssues))
    body: RegisterPushTokenInput,
  ): Promise<DevicePushTokenDto> {
    return this.devices.register(session.userId, body);
  }

  @Delete('push-tokens/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a push token for the current user' })
  async revoke(
    @CurrentSession() session: CurrentSessionInfo,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.devices.revoke(session.userId, id);
  }
}
