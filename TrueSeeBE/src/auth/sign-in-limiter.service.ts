import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { AppConfigService } from '../config/config.module.js';
import { AuthRepository } from './auth.repository.js';

/** Failed-sign-in rate limit keyed by normalized email. */
@Injectable()
export class SignInLimiterService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly config: AppConfigService,
  ) {}

  /** Throws 429 (with Retry-After) when the email is locked. Inserts nothing. */
  async assertNotLocked(email: string): Promise<void> {
    const max = this.config.get('AUTH_LOGIN_MAX_FAILURES');
    const windowMs = this.config.get('AUTH_LOGIN_WINDOW_SECONDS') * 1000;
    const now = Date.now();
    const attempts = await this.repository.listFailedAttemptsSince(
      email,
      new Date(now - windowMs),
    );
    if (attempts.length < max) {
      return;
    }
    // Locked until enough old attempts age out to drop below the threshold.
    const pivot = attempts[attempts.length - max];
    const unlockAt = (pivot?.getTime() ?? now) + windowMs;
    const retryAfter = Math.max(1, Math.ceil((unlockAt - now) / 1000));
    throw new AppError(
      ErrorCode.TOO_MANY_SIGN_IN_ATTEMPTS,
      HttpStatus.TOO_MANY_REQUESTS,
      'Too many sign-in attempts. Try again later.',
      { 'Retry-After': String(retryAfter) },
    );
  }

  async recordFailure(email: string): Promise<void> {
    await this.repository.recordFailedAttempt(email);
    // Opportunistic cleanup of rows outside the window.
    const windowMs = this.config.get('AUTH_LOGIN_WINDOW_SECONDS') * 1000;
    await this.repository.deleteFailedAttemptsBefore(
      new Date(Date.now() - windowMs),
    );
  }

  async recordSuccess(email: string): Promise<void> {
    await this.repository.clearFailedAttempts(email);
  }
}
