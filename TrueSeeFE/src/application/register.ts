import {
  messageForError,
  normalizeEmail,
  validateEmail,
  validatePassword,
  type AuthUser,
} from '../domain/auth';
import type { AuthApi } from '../infrastructure/authApi';
import type { SessionStore } from '../infrastructure/secureSessionStore';
import type { AuthStore } from './authStore';

export type RegisterOutcome =
  | { kind: 'ok'; user: AuthUser }
  | { kind: 'error'; message: string };

export function createRegister(
  authApi: AuthApi,
  sessionStore: SessionStore,
  authStore: AuthStore,
) {
  return async function register(
    emailRaw: string,
    password: string,
  ): Promise<RegisterOutcome> {
    if (!validateEmail(emailRaw)) {
      return { kind: 'error', message: messageForError('EMAIL_INVALID') };
    }
    if (!validatePassword(password)) {
      return {
        kind: 'error',
        message: messageForError('PASSWORD_POLICY_VIOLATION'),
      };
    }
    const email = normalizeEmail(emailRaw);
    const result = await authApi.register(email, password);
    if (!result.ok) {
      if (result.error.kind === 'network' || result.error.kind === 'timeout') {
        return { kind: 'error', message: messageForError('NETWORK') };
      }
      return {
        kind: 'error',
        message: messageForError(
          result.error.code,
          result.error.retryAfterSeconds,
        ),
      };
    }
    const { user, tokens } = result.data;
    await sessionStore.save({
      accessToken: tokens.accessToken,
      accessExpiresAt: tokens.accessTokenExpiresAt,
      refreshToken: tokens.refreshToken,
      refreshExpiresAt: tokens.refreshTokenExpiresAt,
      user,
    });
    authStore.getState().setSignedIn(user);
    return { kind: 'ok', user };
  };
}
