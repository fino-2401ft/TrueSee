import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { PostsApi, UpdatePostInput } from '../infrastructure/postsApi';
import type { UploadsApi } from '../infrastructure/uploadsApi';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import type {
  CommentList,
  FeedPage,
  PostComment,
  PostItem,
  PostMediaType,
  PostVisibility,
} from '../domain/post';
import { guessMimeType } from '../domain/media';
import type { MediaPicker, MediaUploader } from './mediaPorts';
import { createPostMediaUpload } from './postMediaUpload';

type PostOutcome<T> =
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
): PostOutcome<T> {
  if (result.kind === 'ok') return { kind: 'ok', data: result.data };
  if (result.kind === 'rejected') return { kind: 'rejected' };
  if (result.kind === 'offline') return { kind: 'offline' };
  return { kind: 'error', message: result.code ?? 'UNKNOWN' };
}

export function newClientId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export type PostAuthor = PostItem['author'];

export type PostsStore = Pick<
  SqliteMessengerStore,
  | 'upsertLocalPost'
  | 'replaceLocalPostMedia'
  | 'listQueuedLocalPosts'
  | 'listLocalPostMedia'
  | 'enqueue'
>;

export interface PostsUseCaseDeps {
  authorizedFetch: AuthorizedFetch;
  postsApi: PostsApi;
  uploadsApi: UploadsApi;
  picker: MediaPicker;
  uploader: MediaUploader;
  store?: PostsStore;
  getUserId?: () => string | null;
  /** The signed-in user, shown as the author of posts not yet on the server. */
  getAuthor?: () => PostAuthor | null;
}

export interface NewPostMedia {
  mediaType: PostMediaType;
  /** Remote URL, image data URI or local video file URI. */
  url: string;
  durationSeconds?: number;
}

export function createPostsUseCases(deps: PostsUseCaseDeps) {
  const { authorizedFetch, postsApi, uploadsApi, picker, uploader, store } =
    deps;
  const uploadPostMedia = createPostMediaUpload(
    authorizedFetch,
    uploadsApi,
    uploader,
  );

  function authorFor(userId: string): PostAuthor {
    return (
      deps.getAuthor?.() ?? {
        id: userId,
        username: null,
        displayName: null,
        avatarUrl: null,
      }
    );
  }

  function enqueue(
    userId: string,
    opType: 'POST_CREATE' | 'POST_UPDATE' | 'POST_DELETE',
    payload: unknown,
  ): Promise<void> {
    return store!.enqueue({
      id: newClientId(),
      userId,
      opType,
      payloadJson: JSON.stringify(payload),
      status: 'pending',
      attempts: 0,
      nextAttemptAt: null,
      createdAt: new Date().toISOString(),
    });
  }

  function queueUser(): string | null {
    return store ? (deps.getUserId?.() ?? null) : null;
  }

  /** Picks a photo for the composer without uploading it (works offline). */
  async function pickPostImage(): Promise<PostOutcome<string>> {
    const picked = await picker.pickImage({ quality: 0.9 });
    if (picked.kind === 'denied') {
      return { kind: 'error', message: 'Photo library permission denied.' };
    }
    if (picked.kind === 'cancelled' || !picked.media.base64) {
      return { kind: 'error', message: 'No image selected.' };
    }
    const mime = guessMimeType(
      picked.media.mimeType,
      picked.media.uri,
      'image/jpeg',
    );
    return {
      kind: 'ok',
      data: `data:${mime};base64,${picked.media.base64}`,
    };
  }

  /** Picks and uploads at once; used where a public URL is needed now. */
  async function pickAndUploadPostImage(): Promise<PostOutcome<string>> {
    const picked = await pickPostImage();
    if (picked.kind !== 'ok') return picked;
    const uploaded = await uploadPostMedia({
      mediaType: 'IMAGE',
      uri: picked.data,
    });
    if (uploaded.kind === 'offline') {
      return { kind: 'offline' };
    }
    if (uploaded.kind === 'failed' && uploaded.code === 'UPLOAD_REJECTED') {
      return { kind: 'error', message: 'Upload failed.' };
    }
    return mapOutcome(uploaded);
  }

  async function pickAndUploadPostVideo(): Promise<
    PostOutcome<{ url: string; durationSeconds: number }>
  > {
    const picked = await picker.pickVideo({ maxDurationSeconds: 30 });
    if (picked.kind === 'denied') {
      return { kind: 'error', message: 'Photo library permission denied.' };
    }
    if (picked.kind === 'cancelled') {
      return { kind: 'error', message: 'No video selected.' };
    }
    const durationSeconds = picked.media.durationSeconds;
    if (durationSeconds == null) {
      return { kind: 'error', message: 'VIDEO_DURATION_MISSING' };
    }
    if (durationSeconds > 30) {
      return { kind: 'error', message: 'VIDEO_DURATION_EXCEEDED' };
    }
    const uploaded = await uploadPostMedia({
      mediaType: 'VIDEO',
      uri: picked.media.uri,
    });
    if (uploaded.kind === 'ok') {
      return { kind: 'ok', data: { url: uploaded.data, durationSeconds } };
    }
    if (uploaded.kind === 'failed' && uploaded.code === 'UPLOAD_REJECTED') {
      return { kind: 'error', message: 'Upload failed.' };
    }
    return mapOutcome(uploaded);
  }

  /** Saves the post and its files locally and queues it for the sync. */
  async function queuePost(
    userId: string,
    clientPostId: string,
    text: string,
    visibility: PostVisibility,
    media: NewPostMedia[],
  ): Promise<PostItem> {
    const now = new Date().toISOString();
    await store!.upsertLocalPost({
      clientPostId,
      userId,
      serverPostId: null,
      text,
      visibility,
      status: 'queued',
      lastError: null,
      createdAt: now,
      updatedAt: now,
      deletedLocally: 0,
    });
    await store!.replaceLocalPostMedia(
      userId,
      clientPostId,
      media.map((m) => {
        const remote = m.url.startsWith('http');
        return {
          id: newClientId(),
          clientPostId,
          userId,
          mediaType: m.mediaType,
          localUri: remote ? null : m.url,
          remoteUrl: remote ? m.url : null,
          durationSeconds: m.durationSeconds ?? null,
        };
      }),
    );
    // Media come from local_post_media at send time, so uploads made by an
    // earlier attempt are not repeated.
    await enqueue(userId, 'POST_CREATE', { clientPostId, text, visibility });
    return {
      id: clientPostId,
      clientPostId,
      text,
      visibility,
      author: authorFor(userId),
      media: media.map((m, i) => ({
        id: String(i),
        mediaType: m.mediaType,
        url: m.url,
        durationSeconds: m.durationSeconds,
      })),
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isLikedByMe: false,
      recentComments: [],
      createdAt: now,
      syncStatus: 'queued',
    };
  }

  async function createPost(
    text: string,
    visibility: PostVisibility,
    media: NewPostMedia[],
  ): Promise<PostOutcome<PostItem>> {
    const clientPostId = newClientId();
    const userId = queueUser();

    const uploaded: NewPostMedia[] = [];
    for (const item of media) {
      const result = await uploadPostMedia({
        mediaType: item.mediaType,
        uri: item.url,
      });
      if (result.kind === 'ok') {
        uploaded.push({ ...item, url: result.data });
        continue;
      }
      if (result.kind === 'offline' && userId) {
        const remaining = media.slice(uploaded.length);
        return {
          kind: 'ok',
          data: await queuePost(userId, clientPostId, text, visibility, [
            ...uploaded,
            ...remaining,
          ]),
        };
      }
      if (result.kind === 'failed' && result.code === 'UPLOAD_REJECTED') {
        return { kind: 'error', message: 'Upload failed.' };
      }
      return mapOutcome(result);
    }

    const body = { clientPostId, text, visibility, media: uploaded };
    const out = await authorizedFetch((token) =>
      postsApi.createPost(token, body),
    );
    if (out.kind === 'offline' && userId) {
      return {
        kind: 'ok',
        data: await queuePost(userId, clientPostId, text, visibility, uploaded),
      };
    }
    return mapOutcome(out);
  }

  /** `current` lets an offline edit be shown at once and queued. */
  async function updatePost(
    postId: string,
    body: UpdatePostInput,
    current?: PostItem,
  ): Promise<PostOutcome<PostItem>> {
    const out = await authorizedFetch((token) =>
      postsApi.updatePost(token, postId, body),
    );
    const userId = queueUser();
    if (out.kind === 'offline' && userId && current) {
      await enqueue(userId, 'POST_UPDATE', {
        postId,
        clientPostId: current.clientPostId ?? postId,
        body,
      });
      return { kind: 'ok', data: { ...current, ...body } };
    }
    return mapOutcome(out);
  }

  async function deletePost(postId: string): Promise<PostOutcome<void>> {
    const out = await authorizedFetch((token) =>
      postsApi.deletePost(token, postId),
    );
    const userId = queueUser();
    if (out.kind === 'offline' && userId) {
      await enqueue(userId, 'POST_DELETE', { postId, clientPostId: postId });
      return { kind: 'ok', data: undefined };
    }
    return mapOutcome(out);
  }

  /** Posts still waiting in the offline queue, newest first. */
  async function listQueuedPosts(userId: string): Promise<PostItem[]> {
    if (!store) return [];
    const rows = await store.listQueuedLocalPosts(userId);
    const posts: PostItem[] = [];
    for (const row of rows) {
      const media = await store.listLocalPostMedia(userId, row.clientPostId);
      posts.push({
        id: row.clientPostId,
        clientPostId: row.clientPostId,
        text: row.text,
        visibility: row.visibility as PostVisibility,
        author: authorFor(userId),
        media: media.map((m) => ({
          id: m.id,
          mediaType: m.mediaType as PostMediaType,
          url: m.remoteUrl ?? m.localUri ?? '',
          durationSeconds: m.durationSeconds,
        })),
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        isLikedByMe: false,
        recentComments: [],
        createdAt: row.createdAt,
        syncStatus: 'queued',
      });
    }
    return posts;
  }

  /** Puts posts still waiting to be sent above those from the server. */
  async function withQueuedPosts(
    userId: string,
    page: FeedPage,
  ): Promise<FeedPage> {
    const queued = await listQueuedPosts(userId);
    const onServer = new Set(
      page.items.map((p) => p.clientPostId).filter(Boolean),
    );
    const pending = queued.filter((p) => !onServer.has(p.clientPostId));
    return { ...page, items: [...pending, ...page.items] };
  }

  async function loadFeed(cursor?: string): Promise<PostOutcome<FeedPage>> {
    const out = await authorizedFetch((token) => postsApi.feed(token, cursor));
    const me = queueUser();
    if (out.kind !== 'ok' || cursor || !me) return mapOutcome(out);
    return { kind: 'ok', data: await withQueuedPosts(me, out.data) };
  }

  /** Posts of one person that the signed-in user may see. */
  async function loadUserPosts(
    userId: string,
    cursor?: string,
  ): Promise<PostOutcome<FeedPage>> {
    const out = await authorizedFetch((token) =>
      postsApi.userPosts(token, userId, cursor),
    );
    const me = queueUser();
    if (out.kind !== 'ok' || cursor || me !== userId) return mapOutcome(out);
    return { kind: 'ok', data: await withQueuedPosts(me, out.data) };
  }

  async function like(postId: string): Promise<PostOutcome<void>> {
    return mapOutcome(
      await authorizedFetch((token) => postsApi.like(token, postId)),
    );
  }

  async function unlike(postId: string): Promise<PostOutcome<void>> {
    return mapOutcome(
      await authorizedFetch((token) => postsApi.unlike(token, postId)),
    );
  }

  async function listComments(
    postId: string,
  ): Promise<PostOutcome<CommentList>> {
    return mapOutcome(
      await authorizedFetch((token) => postsApi.listComments(token, postId)),
    );
  }

  async function comment(
    postId: string,
    content: string,
    parentId?: string,
  ): Promise<PostOutcome<PostComment>> {
    return mapOutcome(
      await authorizedFetch((token) =>
        postsApi.comment(token, postId, content, parentId),
      ),
    );
  }

  async function updateComment(
    commentId: string,
    content: string,
  ): Promise<PostOutcome<PostComment>> {
    return mapOutcome(
      await authorizedFetch((token) =>
        postsApi.updateComment(token, commentId, content),
      ),
    );
  }

  async function deleteComment(commentId: string): Promise<PostOutcome<void>> {
    return mapOutcome(
      await authorizedFetch((token) =>
        postsApi.deleteComment(token, commentId),
      ),
    );
  }

  async function share(postId: string): Promise<PostOutcome<void>> {
    return mapOutcome(
      await authorizedFetch((token) => postsApi.share(token, postId)),
    );
  }

  async function getPost(postId: string): Promise<PostOutcome<PostItem>> {
    return mapOutcome(
      await authorizedFetch((token) => postsApi.getPost(token, postId)),
    );
  }

  return {
    pickPostImage,
    pickAndUploadPostImage,
    pickAndUploadPostVideo,
    createPost,
    updatePost,
    deletePost,
    loadFeed,
    loadUserPosts,
    like,
    unlike,
    listComments,
    comment,
    updateComment,
    deleteComment,
    share,
    getPost,
  };
}
