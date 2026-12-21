import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { Public } from '../common/public.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  type AuthResponseDto,
  LoginRequestDto,
  RegisterRequestDto,
  WebAuthResponseDto,
} from './auth.dto.js';
import {
  type LoginInput,
  type RegisterInput,
  loginSchema,
  registerSchema,
  resolveRegisterErrorCode,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import {
  WEB_HEADER,
  WebHeaderGuard,
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './web-session.js';

/** Sends the refresh token as a cookie and only the rest as JSON. */
function respond(
  response: Response,
  { user, tokens }: AuthResponseDto,
): WebAuthResponseDto {
  setRefreshCookie(response, tokens);
  return {
    user,
    tokens: {
      accessToken: tokens.accessToken,
      accessTokenExpiresAt: tokens.accessTokenExpiresAt,
    },
  };
}

/** Sessions of the web app. The phone app uses AuthController. */
@ApiTags('auth (web)')
@ApiHeader({ name: WEB_HEADER, required: true, schema: { example: '1' } })
@ApiForbiddenResponse({ description: '`FORBIDDEN`: the header is missing' })
@UseGuards(WebHeaderGuard)
@Controller('auth/web')
export class WebAuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({
    operationId: 'webRegister',
    summary: 'Create an account and start a web session',
  })
  @ApiBody({ type: RegisterRequestDto })
  @ApiCreatedResponse({ type: WebAuthResponseDto })
  @ApiConflictResponse({ description: '`EMAIL_ALREADY_REGISTERED`' })
  async register(
    @Body(new ZodValidationPipe(registerSchema, resolveRegisterErrorCode))
    body: RegisterInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WebAuthResponseDto> {
    return respond(response, await this.auth.register(body, 'WEB'));
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'webLogin',
    summary: 'Sign in; supersedes the other web session, not the phone',
  })
  @ApiBody({ type: LoginRequestDto })
  @ApiOkResponse({ type: WebAuthResponseDto })
  @ApiUnauthorizedResponse({ description: '`INVALID_CREDENTIALS`' })
  @ApiTooManyRequestsResponse({
    description: '`TOO_MANY_SIGN_IN_ATTEMPTS` (see Retry-After header)',
  })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WebAuthResponseDto> {
    return respond(response, await this.auth.login(body, 'WEB'));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'webRefresh',
    summary: 'Continue the session of the refresh cookie',
  })
  @ApiOkResponse({ type: WebAuthResponseDto })
  @ApiUnauthorizedResponse({ description: '`INVALID_REFRESH_TOKEN`' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WebAuthResponseDto> {
    const refreshToken = readRefreshCookie(request);
    return respond(response, await this.auth.refreshWeb(refreshToken));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ operationId: 'webLogout', summary: 'End the web session' })
  @ApiNoContentResponse({ description: 'Session revoked, cookie removed' })
  @ApiUnauthorizedResponse({ description: '`UNAUTHENTICATED`' })
  async logout(
    @CurrentSession() session: CurrentSessionInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(session.sessionId);
    clearRefreshCookie(response);
  }
}
