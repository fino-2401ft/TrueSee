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
import type { PostItem, PostMediaType } from '../domain/post';
import type { Connectivity } from './connectivity';
import type { UploadPostMedia } from './postMediaUpload';
import { createSyncRunner } from './syncRunner';
import { singleTab, type Tabs } from './tabs';

export type PostsSyncStore = Pick<
  SqliteMessengerStore,
  | 'listActiveQueue'
  | 'updateQueueItem'
  | 'removeQueueItem'
  | 'updateLocalPostStatus'
  | 'markLocalPostDeleted'
  | 'listLocalPostMedia'
  | 'setLocalPostMediaRemoteUrl'
  | 'replaceLocalPostMedia'
>;

/** What background sync did to a post written offline. */
export type QueuedPostEvent =
  | { kind: 'sent'; clientPostId: string; post: PostItem }
  | { kind: 'failed'; clientPostId: string; reason: string };

interface QueuedPostCreate {
  clientPostId: string;
  text?: string;
  visibility?: CreatePostInput['visibility'];
  /** Older queue items carried already-uploaded media here. */
  media?: CreatePostInput['media'];
}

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
  uploadPostMedia: UploadPostMedia,
  now?: () => number,
  tabs: Tabs = singleTab,
) {
  const events = tabs.emitter<QueuedPostEvent>('posts');

  /** Uploads attachments not yet uploaded, saving each URL as it lands. */
  async function resolveMedia(
    userId: string,
    payload: QueuedPostCreate,
  ): Promise<AuthorizedOutcome<CreatePostInput['media']>> {
    const rows = await store.listLocalPostMedia(userId, payload.clientPostId);
    if (rows.length === 0) return { kind: 'ok', data: payload.media ?? [] };

    const media: NonNullable<CreatePostInput['media']> = [];
    for (const row of rows) {
      let url = row.remoteUrl;
      if (!url) {
        if (!row.localUri) {
          return { kind: 'failed', code: 'MEDIA_MISSING', status: 400 };
        }
        const uploaded = await uploadPostMedia({
          mediaType: row.mediaType as PostMediaType,
          uri: row.localUri,
        });
        if (uploaded.kind !== 'ok') return uploaded;
        url = uploaded.data;
        await store.setLocalPostMediaRemoteUrl(userId, row.id, url);
      }
      media.push({
        mediaType: row.mediaType as PostMediaType,
        url,
        ...(row.durationSeconds != null
          ? { durationSeconds: row.durationSeconds }
          : {}),
      });
    }
    return { kind: 'ok', data: media };
  }

  const runner = createSyncRunner({
    store,
    connectivity,
    getUserId,
    now,
    tabs,
    handler: {
      opTypes: ['POST_CREATE', 'POST_UPDATE', 'POST_DELETE'],
      async send(userId, item): Promise<AuthorizedOutcome<unknown>> {
        switch (item.opType) {
          case 'POST_CREATE': {
            const payload = JSON.parse(item.payloadJson) as QueuedPostCreate;
            const media = await resolveMedia(userId, payload);
            if (media.kind !== 'ok') return media;
            const body: CreatePostInput = {
              clientPostId: payload.clientPostId,
              text: payload.text,
              visibility: payload.visibility,
              media: media.data,
            };
            return authorizedFetch((token) => postsApi.createPost(token, body));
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
          const post = data as PostItem;
          await store.updateLocalPostStatus(
            userId,
            clientPostId,
            'sent',
            post.id,
            null,
          );
          // The local copies of the files are no longer needed.
          const rows = await store.listLocalPostMedia(userId, clientPostId);
          await store.replaceLocalPostMedia(
            userId,
            clientPostId,
            rows.map((row) => ({ ...row, localUri: null })),
          );
          events.emit({ kind: 'sent', clientPostId, post });
        } else if (item.opType === 'POST_DELETE') {
          await store.markLocalPostDeleted(userId, clientPostId);
        }
      },
      async onGaveUp(userId, item, reason) {
        const clientPostId = clientPostIdOf(item.payloadJson);
        await store.updateLocalPostStatus(
          userId,
          clientPostId,
          'failed',
          undefined,
          reason,
        );
        events.emit({ kind: 'failed', clientPostId, reason });
      },
    },
  });

  return { ...runner, subscribe: events.subscribe };
}
