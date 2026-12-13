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

async function requestJson<T>(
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

function fallbackBase(apiBaseUrl: string): string | undefined {
  try {
    const url = new URL(apiBaseUrl);
    if (url.hostname === '127.0.0.1') return undefined;
    url.hostname = '127.0.0.1';
    return url.toString();
  } catch {
    return undefined;
  }
}

async function requestWithFallback<T>(
  fetchImpl: FetchLike,
  primaryUrl: string,
  backupUrl: string | undefined,
  init: RequestInit,
): Promise<AuthApiResult<T>> {
  const primary = await requestJson<T>(fetchImpl, primaryUrl, init);
  if (primary.ok) return primary;
  if (
    (primary.error.kind === 'network' || primary.error.kind === 'timeout') &&
    backupUrl
  ) {
    return requestJson<T>(fetchImpl, backupUrl, init);
  }
  return primary;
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
  const fb = fallbackBase(apiBaseUrl);
  return {
    createPost(accessToken, body) {
      return requestWithFallback<PostItem>(
        fetchImpl,
        `${apiBaseUrl}/posts`,
        fb ? `${fb}/posts` : undefined,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify(body),
        },
      );
    },
    updatePost(accessToken, postId, body) {
      return requestWithFallback<PostItem>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}`,
        fb ? `${fb}/posts/${postId}` : undefined,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify(body),
        },
      );
    },
    deletePost(accessToken, postId) {
      return requestWithFallback<void>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}`,
        fb ? `${fb}/posts/${postId}` : undefined,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    feed(accessToken, cursor, limit = 10) {
      const qs = new URLSearchParams();
      if (cursor) qs.set('cursor', cursor);
      qs.set('limit', String(limit));
      const path = `/posts/feed?${qs.toString()}`;
      return requestWithFallback<FeedPage>(
        fetchImpl,
        `${apiBaseUrl}${path}`,
        fb ? `${fb}${path}` : undefined,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    like(accessToken, postId) {
      return requestWithFallback<void>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/like`,
        fb ? `${fb}/posts/${postId}/like` : undefined,
        { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    unlike(accessToken, postId) {
      return requestWithFallback<void>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/like`,
        fb ? `${fb}/posts/${postId}/like` : undefined,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    listComments(accessToken, postId) {
      return requestWithFallback<CommentList>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/comments`,
        fb ? `${fb}/posts/${postId}/comments` : undefined,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    comment(accessToken, postId, content, parentId) {
      return requestWithFallback<PostComment>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/comments`,
        fb ? `${fb}/posts/${postId}/comments` : undefined,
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
      return requestWithFallback<PostComment>(
        fetchImpl,
        `${apiBaseUrl}/comments/${commentId}`,
        fb ? `${fb}/comments/${commentId}` : undefined,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ content }),
        },
      );
    },
    deleteComment(accessToken, commentId) {
      return requestWithFallback<void>(
        fetchImpl,
        `${apiBaseUrl}/comments/${commentId}`,
        fb ? `${fb}/comments/${commentId}` : undefined,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    },
    share(accessToken, postId) {
      return requestWithFallback<void>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}/share`,
        fb ? `${fb}/posts/${postId}/share` : undefined,
        { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
    getPost(accessToken, postId) {
      return requestWithFallback<PostItem>(
        fetchImpl,
        `${apiBaseUrl}/posts/${postId}`,
        fb ? `${fb}/posts/${postId}` : undefined,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      );
    },
  };
}
