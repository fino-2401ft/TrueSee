import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import type { CurrentSessionInfo } from '../common/current-session.decorator.js';
import { ErrorCode } from '../common/error-codes.js';
import type { SessionClientType, User } from '../generated/prisma/client.js';
import { AppConfigService } from '../config/config.module.js';
import { AuthRepository, type SessionTokenData } from './auth.repository.js';
import { generateToken, hashToken } from './tokens.js';

export interface TokenPair {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

interface IssuedTokens {
  pair: TokenPair;
  data: SessionTokenData;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly config: AppConfigService,
  ) {}

  private issue(now: Date): IssuedTokens {
    const accessToken = generateToken();
    const refreshToken = generateToken();
    const accessExpiresAt = new Date(
      now.getTime() + this.config.get('AUTH_ACCESS_TTL_SECONDS') * 1000,
    );
    const refreshExpiresAt = new Date(
      now.getTime() + this.config.get('AUTH_REFRESH_TTL_SECONDS') * 1000,
    );
    return {
      pair: {
        accessToken,
        accessTokenExpiresAt: accessExpiresAt.toISOString(),
        refreshToken,
        refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
      },
      data: {
        accessTokenHash: hashToken(accessToken),
        accessExpiresAt,
        refreshTokenHash: hashToken(refreshToken),
        refreshExpiresAt,
      },
    };
  }

  /** Registers a user together with its first session. */
  async createUserWithSession(
    email: string,
    passwordHash: string,
    clientType: SessionClientType = 'MOBILE',
  ): Promise<{ user: User; tokens: TokenPair }> {
    const { pair, data } = this.issue(new Date());
    const user = await this.repository.createUserWithSession(
      email,
      passwordHash,
      data,
      clientType,
    );
    return { user, tokens: pair };
  }

  /** Starts a new session, superseding the user's one of the same type. */
  async startSession(
    userId: string,
    clientType: SessionClientType = 'MOBILE',
  ): Promise<TokenPair> {
    const { pair, data } = this.issue(new Date());
    await this.repository.replaceSessions(userId, data, clientType);
    return pair;
  }

  async authenticate(accessToken: string): Promise<CurrentSessionInfo> {
    const session = await this.repository.findActiveSessionByAccessHash(
      hashToken(accessToken),
      new Date(),
    );
    if (!session) {
      throw unauthenticated();
    }
    return {
      sessionId: session.id,
      userId: session.userId,
      clientType: session.clientType,
    };
  }

  async refresh(
    refreshToken: string,
    clientType: SessionClientType = 'MOBILE',
  ): Promise<{ userId: string; tokens: TokenPair }> {
    const now = new Date();
    const oldHash = hashToken(refreshToken);
    const session = await this.repository.findActiveSessionByRefreshHash(
      oldHash,
      clientType,
      now,
    );
    if (!session) {
      throw invalidRefreshToken();
    }
    const { pair, data } = this.issue(now);
    const rotated = await this.repository.rotateSession(oldHash, data, now);
    if (!rotated) {
      throw invalidRefreshToken();
    }
    return { userId: session.userId, tokens: pair };
  }

  revoke(sessionId: string): Promise<void> {
    return this.repository.revokeSession(sessionId, 'LOGOUT');
  }
}

export function unauthenticated(): AppError {
  return new AppError(
    ErrorCode.UNAUTHENTICATED,
    HttpStatus.UNAUTHORIZED,
    'Authentication required',
  );
}

function invalidRefreshToken(): AppError {
  return new AppError(
    ErrorCode.INVALID_REFRESH_TOKEN,
    HttpStatus.UNAUTHORIZED,
    'Refresh token is invalid',
  );
}
