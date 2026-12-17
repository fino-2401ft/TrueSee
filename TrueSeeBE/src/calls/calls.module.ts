import { Module, forwardRef } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { CallsController } from './calls.controller.js';
import { CallsRepository } from './calls.repository.js';
import { CallsService } from './calls.service.js';

@Module({
  imports: [forwardRef(() => RealtimeModule)],
  controllers: [CallsController],
  providers: [CallsRepository, CallsService],
  exports: [CallsService],
})
export class CallsModule {}
