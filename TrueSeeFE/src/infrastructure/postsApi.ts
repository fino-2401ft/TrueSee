import type { AuthApiError, AuthApiResult } from './authApi';
import { AUTH_TIMEOUT_MS } from './authApi';
import type {
  CommentList,
  FeedPage,
  PostComment,
  PostItem,
  PostVisibility,
} from '../domain/post';

type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, 'status' | 'ok' | 'headers' | 'json'>>;

async function parseError(
  response: Pick<Response, 'status' | 'headers' | 'json'>,
): Promise<AuthApiError> {
  let code = 'UNKNOWN';
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    if (body.error?.code) code = body.error.code;
  } catch {
    // keep UNKNOWN
  }
  return { kind: 'api', status: response.status, code };
}

export async function requestJson<T>(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
): Promise<AuthApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (!response.ok) return { ok: false, error: await parseError(response) };
    if (response.status === 204) return { ok: true, data: undefined as T };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return {
      ok: false,
      error: controller.signal.aborted
        ? { kind: 'timeout' }
        : { kind: 'network' },
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface CreatePostInput {
  clientPostId: string;
  text?: string;
  visibility?: PostVisibility;
  media?: Array<{
    mediaType: 'IMAGE' | 'VIDEO';
    url: string;
    durationSeconds?: number;
  }>;
}

export interface UpdatePostInput {
  text?: string;
  visibility?: PostVisibility;
}

export interface PostsApi {
  createPost(
    accessToken: string,
    body: CreatePostInput,
  ): Promise<AuthApiResult<PostItem>>;
  updatePost(
    accessToken: string,
    postId: string,
    body: UpdatePostInput,
  ): Promise<AuthApiResult<PostItem>>;
  deletePost(accessToken: string, postId: string): Promise<AuthApiResult<void>>;
  feed(
    accessToken: string,
    cursor?: string,
    limit?: number,
  ): Promise<AuthApiResult<FeedPage>>;
  userPosts(
    accessToken: string,
    userId: string,
    cursor?: string,
  ): Promise<AuthApiResult<FeedPage>>;
  like(accessToken: string, postId: string): Promise<AuthApiResult<void>>;
  unlike(accessToken: string, postId: string): Promise<AuthApiResult<void>>;
  listComments(
    accessToken: string,
    postId: string,
  ): Promise<AuthApiResult<CommentList>>;
  comment(
    accessToken: string,
    postId: string,
    content: string,
    parentId?: string,
  ): Promise<AuthApiResult<PostComment>>;
  updateComment(
    accessToken: string,
    commentId: string,
    content: string,
  ): Promise<AuthApiResult<PostComment>>;
  deleteComment(
    accessToken: string,
    commentId: string,
  ): Promise<AuthApiResult<void>>;
  share(accessToken: string, postId: string): Promise<AuthApiResult<void>>;
  getPost(
    accessToken: string,
    postId: string,
  ): Promise<AuthApiResult<PostItem>>;
}

export function createPostsApi(
  apiBaseUrl: string,
  fetchImpl: FetchLike = fetch,
): PostsApi {
  return {
    createPost(accessToken, body) {
      return requestJson<PostItem>(fetchImpl, `${apiBaseUrl}/posts`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(body),
      });
    },
    updatePost(accessToken, postId, body) {
      return requestJson<PostItem>(fetchImpl, `${apiBaseUrl}/posts/${postId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(body),
      });
    },
    deletePost(accessToken, postId) {
      return requestJson<void>(fetchImpl, `${apiBaseUrl}/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
    feed(accessToken, cursor, limit = 10) {
      const qs = new URLSearchParams();
      if (cursor) qs.set('cursor', cursor);
      qs.set('limit', String(limit));
      const path = `/posts/feed?${qs.toString()}`;
      return requestJson<FeedPage>(fetchImpl, `${apiBaseUrl}${path}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
    userPosts(accessToken, userId, cursor) {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
      return requestJson<FeedPage>(
        fetchImpl,
        `${apiBaseUrl}/users/${userId}/posts${query}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    like(accessToken, postId) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/like`,
        { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    unlike(accessToken, postId) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/like`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    listComments(accessToken, postId) {
      return requestJson<CommentList>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/comments`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    comment(accessToken, postId, content, parentId) {
      return requestJson<PostComment>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/comments`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({
            content,
            ...(parentId ? { parentId } : {}),
          }),
        },
      );
    },
    updateComment(accessToken, commentId, content) {
      return requestJson<PostComment>(
        fetchImpl,
        `${apiBaseUrl}/comments/${commentId}`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ content }),
        },
      );
    },
    deleteComment(accessToken, commentId) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/comments/${commentId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    share(accessToken, postId) {
      return requestJson<void>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/share`,
        { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    getPost(accessToken, postId) {
      return requestJson<PostItem>(fetchImpl, `${apiBaseUrl}/posts/${postId}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
  };
}
