import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import type { TokenPair } from './session.service.js';

export const WEB_HEADER = 'x-truesee-web';
const REFRESH_COOKIE = 'truesee_refresh';

// Browsers also accept Secure cookies from http://localhost (not Safari).
const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api/v1/auth/web',
};

export function setRefreshCookie(response: Response, tokens: TokenPair): void {
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...COOKIE_OPTIONS,
    expires: new Date(tokens.refreshTokenExpiresAt),
  });
}

export function clearRefreshCookie(response: Response): void {
  response.clearCookie(REFRESH_COOKIE, COOKIE_OPTIONS);
}

export function readRefreshCookie(request: Request): string {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === REFRESH_COOKIE && value) return value;
  }
  return '';
}

/**
 * Stops cross-site request forgery: a form on another site cannot set this
 * header, and a script there needs a CORS approval it does not get.
 */
@Injectable()
export class WebHeaderGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.headers[WEB_HEADER]) return true;
    throw new AppError(
      ErrorCode.FORBIDDEN,
      HttpStatus.FORBIDDEN,
      'Only the TrueSee web app may use this address',
    );
  }
}
