import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { ChatGateway } from './chat.gateway.js';

@Module({
  imports: [AuthModule, ConversationsModule, MessagesModule],
  providers: [ChatGateway],
  exports: [ChatGateway],
})
export class RealtimeModule {}
