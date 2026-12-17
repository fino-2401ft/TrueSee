import type { AuthUser } from '../domain/auth';
import {
  messageForProfileError,
  normalizeDisplayName,
  normalizeUsername,
  validateBio,
  validateDisplayName,
  validateUsername,
} from '../domain/profile';
import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { SessionStore } from '../infrastructure/secureSessionStore';
import {
  profileToAuthUser,
  type PatchProfileBody,
  type UsersApi,
} from '../infrastructure/usersApi';
import type { AuthStore } from './authStore';

export type UpdateProfileOutcome =
  | { kind: 'ok'; user: AuthUser }
  | { kind: 'error'; message: string }
  | { kind: 'sessionExpired'; message: string };

export function createUpdateProfile(
  authorizedFetch: AuthorizedFetch,
  usersApi: UsersApi,
  sessionStore: SessionStore,
  authStore: AuthStore,
) {
  return async function updateProfile(
    input: PatchProfileBody,
  ): Promise<UpdateProfileOutcome> {
    const body: PatchProfileBody = { ...input };
    if (body.username !== undefined) {
      if (!validateUsername(body.username)) {
        return {
          kind: 'error',
          message: messageForProfileError('USERNAME_INVALID'),
        };
      }
      body.username = normalizeUsername(body.username);
    }
    if (body.displayName !== undefined) {
      if (!validateDisplayName(body.displayName)) {
        return {
          kind: 'error',
          message: messageForProfileError('DISPLAY_NAME_INVALID'),
        };
      }
      body.displayName = normalizeDisplayName(body.displayName);
    }
    if (body.bio !== undefined && body.bio !== null) {
      if (!validateBio(body.bio)) {
        return {
          kind: 'error',
          message: messageForProfileError('BIO_INVALID'),
        };
      }
      const trimmed = body.bio.trim();
      body.bio = trimmed.length === 0 ? null : trimmed;
    }

    const outcome = await authorizedFetch((token) =>
      usersApi.patchMe(token, body),
    );
    if (outcome.kind === 'offline') {
      return { kind: 'error', message: messageForProfileError('NETWORK') };
    }
    if (outcome.kind === 'rejected') {
      // SecureStore may already be cleared by refresh; keep Zustand in sync.
      authStore.getState().setSignedOut();
      return {
        kind: 'sessionExpired',
        message: messageForProfileError('UNAUTHENTICATED'),
      };
    }
    if (outcome.kind === 'failed') {
      return {
        kind: 'error',
        message: messageForProfileError(outcome.code ?? 'UNKNOWN'),
      };
    }

    const current = authStore.getState().user;
    if (!current) {
      authStore.getState().setSignedOut();
      return {
        kind: 'sessionExpired',
        message: messageForProfileError('UNAUTHENTICATED'),
      };
    }

    const user = profileToAuthUser(outcome.data, current.email);
    authStore.getState().updateUser(user);
    const session = await sessionStore.load();
    if (session) {
      await sessionStore.save({ ...session, user });
    }
    return { kind: 'ok', user };
  };
}
