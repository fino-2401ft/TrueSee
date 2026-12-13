import type {
  AuthorizedFetch,
  AuthorizedOutcome,
} from '../infrastructure/authorizedFetch';
import type {
  CreatePostInput,
  PostsApi,
  UpdatePostInput,
} from '../infrastructure/postsApi';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import type { PostItem } from '../domain/post';
import type { Connectivity } from './connectivity';
import { createSyncRunner } from './syncRunner';

export type PostsSyncStore = Pick<
  SqliteMessengerStore,
  | 'listActiveQueue'
  | 'updateQueueItem'
  | 'removeQueueItem'
  | 'updateLocalPostStatus'
  | 'markLocalPostDeleted'
>;

interface QueuedPostEdit {
  postId: string;
  clientPostId: string;
  body: UpdatePostInput;
}

interface QueuedPostDelete {
  postId: string;
  clientPostId: string;
}

function clientPostIdOf(payloadJson: string): string {
  return (JSON.parse(payloadJson) as { clientPostId: string }).clientPostId;
}

export function createPostsSync(
  authorizedFetch: AuthorizedFetch,
  postsApi: PostsApi,
  store: PostsSyncStore,
  getUserId: () => string | null,
  connectivity: Connectivity,
  now?: () => number,
) {
  return createSyncRunner({
    store,
    connectivity,
    getUserId,
    now,
    handler: {
      opTypes: ['POST_CREATE', 'POST_UPDATE', 'POST_DELETE'],
      async send(_userId, item): Promise<AuthorizedOutcome<unknown>> {
        switch (item.opType) {
          case 'POST_CREATE': {
            const payload = JSON.parse(item.payloadJson) as CreatePostInput;
            return authorizedFetch((token) =>
              postsApi.createPost(token, payload),
            );
          }
          case 'POST_UPDATE': {
            const payload = JSON.parse(item.payloadJson) as QueuedPostEdit;
            return authorizedFetch((token) =>
              postsApi.updatePost(token, payload.postId, payload.body),
            );
          }
          case 'POST_DELETE': {
            const payload = JSON.parse(item.payloadJson) as QueuedPostDelete;
            const result = await authorizedFetch((token) =>
              postsApi.deletePost(token, payload.postId),
            );
            // Already gone on the server is the outcome we wanted.
            if (result.kind === 'failed' && result.code === 'NOT_FOUND') {
              return { kind: 'ok', data: undefined };
            }
            return result;
          }
          default:
            throw new Error(`Unsupported op ${item.opType}`);
        }
      },
      async onSent(userId, item, data) {
        const clientPostId = clientPostIdOf(item.payloadJson);
        if (item.opType === 'POST_CREATE') {
          await store.updateLocalPostStatus(
            userId,
            clientPostId,
            'sent',
            (data as PostItem).id,
            null,
          );
        } else if (item.opType === 'POST_DELETE') {
          await store.markLocalPostDeleted(userId, clientPostId);
        }
      },
      async onGaveUp(userId, item, reason) {
        await store.updateLocalPostStatus(
          userId,
          clientPostIdOf(item.payloadJson),
          'failed',
          undefined,
          reason,
        );
      },
    },
  });
}
