import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { NotificationsApi } from '../infrastructure/notificationsApi';
import type { NotificationPage } from '../domain/notification';

type Outcome<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'rejected' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

function mapOutcome<T>(
  result:
    | { kind: 'ok'; data: T }
    | { kind: 'rejected' }
    | { kind: 'offline' }
    | { kind: 'failed'; code?: string },
): Outcome<T> {
  if (result.kind === 'ok') return { kind: 'ok', data: result.data };
  if (result.kind === 'rejected') return { kind: 'rejected' };
  if (result.kind === 'offline') return { kind: 'offline' };
  return { kind: 'error', message: result.code ?? 'UNKNOWN' };
}

export function createNotificationsUseCases(
  authorizedFetch: AuthorizedFetch,
  api: NotificationsApi,
) {
  return {
    async list(opts?: {
      cursor?: string;
      unreadOnly?: boolean;
    }): Promise<Outcome<NotificationPage>> {
      return mapOutcome(
        await authorizedFetch((token) => api.list(token, opts)),
      );
    },
    async markRead(id: string): Promise<Outcome<void>> {
      return mapOutcome(
        await authorizedFetch((token) => api.markRead(token, id)),
      );
    },
    async markAllRead(): Promise<Outcome<void>> {
      return mapOutcome(
        await authorizedFetch((token) => api.markAllRead(token)),
      );
    },
  };
}
