import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import type { SessionClientType, User } from '../generated/prisma/client.js';
import { AuthRepository, DuplicateEmailError } from './auth.repository.js';
import type { AuthResponseDto, UserDto } from './auth.dto.js';
import type {
  LoginInput,
  RefreshInput,
  RegisterInput,
} from './auth.schemas.js';
import { normalizeEmail } from './email.js';
import { PasswordService } from './password.service.js';
import { SessionService, type TokenPair } from './session.service.js';
import { SignInLimiterService } from './sign-in-limiter.service.js';

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    bio: user.bio,
    category: user.category,
    location: user.location,
    website: user.website,
    work: user.work,
    isVerified: user.isVerified,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly limiter: SignInLimiterService,
  ) {}

  async register(
    input: RegisterInput,
    clientType: SessionClientType = 'MOBILE',
  ): Promise<AuthResponseDto> {
    const email = normalizeEmail(input.email);
    if (await this.repository.findUserByEmail(email)) {
      throw emailAlreadyRegistered();
    }
    const passwordHash = await this.passwords.hash(input.password);
    try {
      const { user, tokens } = await this.sessions.createUserWithSession(
        email,
        passwordHash,
        clientType,
      );
      return { user: toUserDto(user), tokens };
    } catch (error) {
      if (error instanceof DuplicateEmailError) {
        throw emailAlreadyRegistered();
      }
      throw error;
    }
  }

  async login(
    input: LoginInput,
    clientType: SessionClientType = 'MOBILE',
  ): Promise<AuthResponseDto> {
    const email = normalizeEmail(input.email);
    await this.limiter.assertNotLocked(email);

    const user = await this.repository.findUserByEmail(email);
    const valid = user
      ? await this.passwords.verify(user.passwordHash, input.password)
      : await this.passwords.verifyDummy(input.password);
    if (!user || !valid) {
      await this.limiter.recordFailure(email);
      throw new AppError(
        ErrorCode.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
        'Invalid email or password',
      );
    }

    await this.limiter.recordSuccess(email);
    const tokens = await this.sessions.startSession(user.id, clientType);
    return { user: toUserDto(user), tokens };
  }

  async refresh(input: RefreshInput): Promise<TokenPair> {
    return (await this.sessions.refresh(input.refreshToken)).tokens;
  }

  /** A page that loads knows nobody yet, so this also returns the user. */
  async refreshWeb(refreshToken: string): Promise<AuthResponseDto> {
    const { userId, tokens } = await this.sessions.refresh(refreshToken, 'WEB');
    return { user: await this.me(userId), tokens };
  }

  logout(sessionId: string): Promise<void> {
    return this.sessions.revoke(sessionId);
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.repository.findUserById(userId);
    if (!user) {
      throw new AppError(
        ErrorCode.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        'Authentication required',
      );
    }
    return toUserDto(user);
  }
}

function emailAlreadyRegistered(): AppError {
  return new AppError(
    ErrorCode.EMAIL_ALREADY_REGISTERED,
    HttpStatus.CONFLICT,
    'Email is already registered',
  );
}
