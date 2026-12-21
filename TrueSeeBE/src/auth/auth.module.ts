import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessTokenGuard } from './access-token.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';
import { SignInLimiterService } from './sign-in-limiter.service.js';
import { WebAuthController } from './web-auth.controller.js';

@Module({
  controllers: [AuthController, WebAuthController],
  providers: [
    AuthRepository,
    AuthService,
    PasswordService,
    SessionService,
    SignInLimiterService,
    { provide: APP_GUARD, useClass: AccessTokenGuard },
  ],
  exports: [SessionService],
})
export class AuthModule {}
