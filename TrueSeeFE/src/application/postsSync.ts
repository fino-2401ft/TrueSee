import NetInfo from '@react-native-community/netinfo';
import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { PostsApi } from '../infrastructure/postsApi';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import type {
  CreatePostInput,
  UpdatePostInput,
} from '../infrastructure/postsApi';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;

const MAX_PARALLEL = 3;

export function createPostsSync(
  authorizedFetch: AuthFetch,
  postsApi: PostsApi,
  sqlite: SqliteMessengerStore,
  getUserId: () => string | null,
) {
  let flushing = false;

  async function flushQueue(): Promise<void> {
    const userId = getUserId();
    if (!userId || flushing) return;
    const net = await NetInfo.fetch();
    if (!net.isConnected || net.isInternetReachable === false) return;

    flushing = true;
    try {
      const pending = (await sqlite.listPending(userId)).filter((i) =>
        i.opType.startsWith('POST_'),
      );
      let inFlight = 0;
      for (const item of pending) {
        while (inFlight >= MAX_PARALLEL) {
          await new Promise((r) => setTimeout(r, 50));
        }
        inFlight += 1;
        await sqlite.updateQueueStatus(item.id, 'in_flight', item.attempts + 1);
        try {
          if (item.opType === 'POST_CREATE') {
            const payload = JSON.parse(item.payloadJson) as CreatePostInput;
            const result = await authorizedFetch((token) =>
              postsApi.createPost(token, payload),
            );
            if (result.kind === 'ok') {
              await sqlite.updateLocalPostStatus(
                userId,
                payload.clientPostId,
                'sent',
                result.data.id,
                null,
              );
              await sqlite.removeQueueItem(item.id);
            } else if (result.kind === 'offline') {
              await sqlite.updateQueueStatus(
                item.id,
                'pending',
                item.attempts + 1,
              );
            } else {
              await sqlite.updateLocalPostStatus(
                userId,
                payload.clientPostId,
                'failed',
                undefined,
                result.kind === 'failed' ? result.code : 'ERROR',
              );
              await sqlite.updateQueueStatus(
                item.id,
                'failed',
                item.attempts + 1,
              );
            }
          } else if (item.opType === 'POST_UPDATE') {
            const payload = JSON.parse(item.payloadJson) as {
              postId: string;
              clientPostId: string;
              body: UpdatePostInput;
            };
            const result = await authorizedFetch((token) =>
              postsApi.updatePost(token, payload.postId, payload.body),
            );
            if (result.kind === 'ok') {
              await sqlite.removeQueueItem(item.id);
            } else if (result.kind === 'offline') {
              await sqlite.updateQueueStatus(
                item.id,
                'pending',
                item.attempts + 1,
              );
            } else if (
              result.kind === 'failed' &&
              result.code === 'NOT_FOUND'
            ) {
              await sqlite.upsertLocalPost({
                clientPostId: payload.clientPostId,
                userId,
                serverPostId: payload.postId,
                text: '',
                visibility: 'PUBLIC',
                status: 'failed',
                lastError: 'NOT_FOUND',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                deletedLocally: 1,
              });
              await sqlite.removeQueueItem(item.id);
            } else {
              await sqlite.updateQueueStatus(
                item.id,
                'failed',
                item.attempts + 1,
              );
            }
          } else if (item.opType === 'POST_DELETE') {
            const payload = JSON.parse(item.payloadJson) as {
              postId: string;
              clientPostId: string;
            };
            const result = await authorizedFetch((token) =>
              postsApi.deletePost(token, payload.postId),
            );
            if (
              result.kind === 'ok' ||
              (result.kind === 'failed' && result.code === 'NOT_FOUND')
            ) {
              await sqlite.upsertLocalPost({
                clientPostId: payload.clientPostId,
                userId,
                serverPostId: payload.postId,
                text: '',
                visibility: 'PUBLIC',
                status: 'sent',
                lastError: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                deletedLocally: 1,
              });
              await sqlite.removeQueueItem(item.id);
            } else if (result.kind === 'offline') {
              await sqlite.updateQueueStatus(
                item.id,
                'pending',
                item.attempts + 1,
              );
            } else {
              await sqlite.updateQueueStatus(
                item.id,
                'failed',
                item.attempts + 1,
              );
            }
          }
        } catch {
          await sqlite.updateQueueStatus(item.id, 'failed', item.attempts + 1);
        } finally {
          inFlight -= 1;
        }
      }
    } finally {
      flushing = false;
    }
  }

  function start(): () => void {
    const sub = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        void flushQueue();
      }
    });
    void flushQueue();
    return () => sub();
  }

  return { flushQueue, start };
}
