import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { CommentsController } from './comments.controller.js';
import { PostsController } from './posts.controller.js';
import { PostsRepository } from './posts.repository.js';
import { PostsService } from './posts.service.js';

@Module({
  imports: [NotificationsModule],
  controllers: [PostsController, CommentsController],
  providers: [PostsRepository, PostsService],
  exports: [PostsService, PostsRepository],
})
export class PostsModule {}
