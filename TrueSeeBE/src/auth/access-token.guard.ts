import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../common/current-session.decorator.js';
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';
import { SessionService, unauthenticated } from './session.service.js';

const BEARER = /^Bearer\s+(\S+)$/i;

/** Global guard: every route needs a valid bearer access token unless @Public(). */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Socket.IO gateway authenticates in handleConnection; skip HTTP bearer here.
    if (context.getType() !== 'http') {
      return true;
    }
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = BEARER.exec(request.headers.authorization ?? '');
    const token = match?.[1];
    if (!token) {
      throw unauthenticated();
    }
    request.authSession = await this.sessions.authenticate(token);
    return true;
  }
}
