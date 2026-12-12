import {
  messageForError,
  normalizeEmail,
  type AuthUser,
} from '../domain/auth';
import type { AuthApi } from '../infrastructure/authApi';
import type { SessionStore } from '../infrastructure/secureSessionStore';
import type { AuthStore } from './authStore';

export type SignInOutcome =
  | { kind: 'ok'; user: AuthUser }
  | { kind: 'error'; message: string };

export function createSignIn(
  authApi: AuthApi,
  sessionStore: SessionStore,
  authStore: AuthStore,
) {
  return async function signIn(
    emailRaw: string,
    password: string,
  ): Promise<SignInOutcome> {
    const email = normalizeEmail(emailRaw);
    if (!email || !password) {
      return { kind: 'error', message: messageForError('VALIDATION_FAILED') };
    }
    const result = await authApi.login(email, password);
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
