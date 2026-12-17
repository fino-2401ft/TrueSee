import { Module, forwardRef } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { CallRooms } from './call-rooms.js';
import { CallsController } from './calls.controller.js';
import { CallsRepository } from './calls.repository.js';
import { CallsService } from './calls.service.js';

@Module({
  imports: [forwardRef(() => RealtimeModule), NotificationsModule],
  controllers: [CallsController],
  providers: [CallRooms, CallsRepository, CallsService],
  exports: [CallsService],
})
export class CallsModule {}
