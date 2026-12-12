import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface CurrentSessionInfo {
  sessionId: string;
  userId: string;
}

export type AuthenticatedRequest = Request & {
  authSession?: CurrentSessionInfo;
};

/** Injects the session resolved by AccessTokenGuard. */
export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentSessionInfo | undefined =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().authSession,
);
