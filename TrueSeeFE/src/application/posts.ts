import * as ImagePicker from 'expo-image-picker';
import { uploadImageToCloudinary } from '../infrastructure/cloudinaryUpload';
import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { PostsApi } from '../infrastructure/postsApi';
import type { UploadsApi } from '../infrastructure/uploadsApi';
import type { SqliteMessengerStore } from '../infrastructure/sqliteMessengerStore';
import type {
  CommentList,
  FeedPage,
  PostComment,
  PostItem,
  PostVisibility,
} from '../domain/post';

type AuthorizedFetch = ReturnType<typeof createAuthorizedFetch>;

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

function newClientId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createPostsUseCases(
  authorizedFetch: AuthorizedFetch,
  postsApi: PostsApi,
  uploadsApi: UploadsApi,
  sqlite?: SqliteMessengerStore,
  getUserId?: () => string | null,
) {
  async function pickAndUploadPostImage(): Promise<PostOutcome<string>> {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return { kind: 'error', message: 'Photo library permission denied.' };
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]?.base64) {
      return { kind: 'error', message: 'No image selected.' };
    }

    const sig = await authorizedFetch((token) =>
      uploadsApi.createPostMediaSignature(token),
    );
    if (sig.kind !== 'ok') return mapOutcome(sig);

    const uploaded = await uploadImageToCloudinary(
      sig.data,
      `data:image/jpeg;base64,${picked.assets[0].base64}`,
    );
    if (!uploaded.ok) {
      return {
        kind: uploaded.reason === 'network' ? 'offline' : 'error',
        message: uploaded.message ?? 'Upload failed.',
      };
    }
    return { kind: 'ok', data: uploaded.secureUrl };
  }

  async function pickAndUploadPostVideo(): Promise<
    PostOutcome<{ url: string; durationSeconds: number }>
  > {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return { kind: 'error', message: 'Photo library permission denied.' };
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: false,
      videoMaxDuration: 30,
    });
    if (picked.canceled || !picked.assets[0]) {
      return { kind: 'error', message: 'No video selected.' };
    }
    const asset = picked.assets[0];
    const durationSeconds =
      asset.duration != null ? asset.duration / 1000 : null;
    if (durationSeconds == null) {
      return { kind: 'error', message: 'VIDEO_DURATION_MISSING' };
    }
    if (durationSeconds > 30) {
      return { kind: 'error', message: 'VIDEO_DURATION_EXCEEDED' };
    }

    const sig = await authorizedFetch((token) =>
      uploadsApi.createPostVideoSignature
        ? uploadsApi.createPostVideoSignature(token)
        : uploadsApi.createPostMediaSignature(token),
    );
    if (sig.kind !== 'ok') return mapOutcome(sig);

    // Reuse image uploader path for signed Cloudinary form; video URI without base64.
    const uploaded = await uploadImageToCloudinary(sig.data, asset.uri);
    if (!uploaded.ok) {
      return {
        kind: uploaded.reason === 'network' ? 'offline' : 'error',
        message: uploaded.message ?? 'Upload failed.',
      };
    }
    return { kind: 'ok', data: { url: uploaded.secureUrl, durationSeconds } };
  }

  async function createPost(
    text: string,
    visibility: PostVisibility,
    media: Array<{
      mediaType: 'IMAGE' | 'VIDEO';
      url: string;
      durationSeconds?: number;
    }>,
  ): Promise<PostOutcome<PostItem>> {
    const clientPostId = newClientId();
    const body = {
      clientPostId,
      text,
      visibility,
      media,
    };
    const out = await authorizedFetch((token) =>
      postsApi.createPost(token, body),
    );
    if (out.kind === 'offline' && sqlite && getUserId) {
      const userId = getUserId();
      if (userId) {
        const now = new Date().toISOString();
        await sqlite.upsertLocalPost({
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
        await sqlite.replaceLocalPostMedia(
          userId,
          clientPostId,
          media.map((m) => ({
            id: newClientId(),
            clientPostId,
            userId,
            mediaType: m.mediaType,
            localUri: null,
            remoteUrl: m.url,
            durationSeconds: m.durationSeconds ?? null,
          })),
        );
        await sqlite.enqueue({
          id: newClientId(),
          userId,
          opType: 'POST_CREATE',
          payloadJson: JSON.stringify(body),
          status: 'pending',
          attempts: 0,
          nextAttemptAt: null,
          createdAt: now,
        });
        return {
          kind: 'ok',
          data: {
            id: clientPostId,
            clientPostId,
            text,
            visibility,
            author: {
              id: userId,
              username: null,
              displayName: null,
              avatarUrl: null,
            },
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
          },
        };
      }
    }
    return mapOutcome(out);
  }

  async function updatePost(
    postId: string,
    body: { text?: string; visibility?: PostVisibility },
  ): Promise<PostOutcome<PostItem>> {
    return mapOutcome(
      await authorizedFetch((token) =>
        postsApi.updatePost(token, postId, body),
      ),
    );
  }

  async function deletePost(postId: string): Promise<PostOutcome<void>> {
    return mapOutcome(
      await authorizedFetch((token) => postsApi.deletePost(token, postId)),
    );
  }

  async function loadFeed(cursor?: string): Promise<PostOutcome<FeedPage>> {
    const out = await authorizedFetch((token) => postsApi.feed(token, cursor));
    return mapOutcome(out);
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
    pickAndUploadPostImage,
    pickAndUploadPostVideo,
    createPost,
    updatePost,
    deletePost,
    loadFeed,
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
