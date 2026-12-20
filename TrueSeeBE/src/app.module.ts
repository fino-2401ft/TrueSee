import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { AppConfigModule } from './config/config.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { UsersModule } from './users/users.module.js';
import { FollowsModule } from './follows/follows.module.js';
import { PostsModule } from './posts/posts.module.js';
import { StoriesModule } from './stories/stories.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { ConversationsModule } from './conversations/conversations.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { CallsModule } from './calls/calls.module.js';
import { DevicesModule } from './devices/devices.module.js';
import { RecommendationsModule } from './recommendations/recommendations.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggingModule,
    DatabaseModule,
    HealthModule,
    AuthModule,
    UsersModule,
    FollowsModule,
    PostsModule,
    StoriesModule,
    NotificationsModule,
    DevicesModule,
    UploadsModule,
    ConversationsModule,
    MessagesModule,
    RealtimeModule,
    CallsModule,
    RecommendationsModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
