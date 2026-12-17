import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module.js';
import { FcmClient } from './fcm.client.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';
import { PushService } from './push.service.js';

@Module({
  imports: [DevicesModule],
  controllers: [NotificationsController],
  providers: [
    FcmClient,
    NotificationsRepository,
    NotificationsService,
    PushService,
  ],
  exports: [NotificationsService, PushService],
})
export class NotificationsModule {}
