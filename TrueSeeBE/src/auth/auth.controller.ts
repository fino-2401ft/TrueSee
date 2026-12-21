import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { Public } from '../common/public.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  AuthResponseDto,
  LoginRequestDto,
  RefreshRequestDto,
  RegisterRequestDto,
  TokenPairDto,
  UserDto,
} from './auth.dto.js';
import {
  type LoginInput,
  type RefreshInput,
  type RegisterInput,
  loginSchema,
  refreshSchema,
  registerSchema,
  resolveRegisterErrorCode,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import type { TokenPair } from './session.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({
    operationId: 'register',
    summary: 'Create an account and start a session',
  })
  @ApiBody({ type: RegisterRequestDto })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiConflictResponse({ description: '`EMAIL_ALREADY_REGISTERED`' })
  register(
    @Body(new ZodValidationPipe(registerSchema, resolveRegisterErrorCode))
    body: RegisterInput,
  ): Promise<AuthResponseDto> {
    return this.auth.register(body);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'login',
    summary: 'Sign in; supersedes the other phone session, not the web',
  })
  @ApiBody({ type: LoginRequestDto })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: '`INVALID_CREDENTIALS`' })
  @ApiTooManyRequestsResponse({
    description: '`TOO_MANY_SIGN_IN_ATTEMPTS` (see Retry-After header)',
  })
  login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
  ): Promise<AuthResponseDto> {
    return this.auth.login(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'refresh',
    summary: 'Exchange a refresh token for a new token pair',
  })
  @ApiBody({ type: RefreshRequestDto })
  @ApiOkResponse({ type: TokenPairDto })
  @ApiUnauthorizedResponse({ description: '`INVALID_REFRESH_TOKEN`' })
  refresh(
    @Body(new ZodValidationPipe(refreshSchema)) body: RefreshInput,
  ): Promise<TokenPair> {
    return this.auth.refresh(body);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    operationId: 'logout',
    summary: 'Revoke the current session',
  })
  @ApiNoContentResponse({ description: 'Session revoked' })
  @ApiUnauthorizedResponse({ description: '`UNAUTHENTICATED`' })
  async logout(@CurrentSession() session: CurrentSessionInfo): Promise<void> {
    await this.auth.logout(session.sessionId);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ operationId: 'me', summary: 'Current signed-in user' })
  @ApiOkResponse({ type: UserDto })
  @ApiUnauthorizedResponse({ description: '`UNAUTHENTICATED`' })
  me(@CurrentSession() session: CurrentSessionInfo): Promise<UserDto> {
    return this.auth.me(session.userId);
  }
}
