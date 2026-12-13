import { createPostsSync } from '../../src/application/postsSync';
import type { AuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import type { AuthApiResult } from '../../src/infrastructure/authApi';
import type { PostsApi } from '../../src/infrastructure/postsApi';
import type { PostItem } from '../../src/domain/post';
import { createFakeConnectivity, createFakeStore, USER_ID } from './syncFakes';

const authorizedFetch = (async (call) => {
  const result = await call('token');
  if (result.ok) return { kind: 'ok', data: result.data };
  if (result.error.kind !== 'api') return { kind: 'offline' };
  return {
    kind: 'failed',
    code: result.error.code,
    status: result.error.status,
  };
}) as AuthorizedFetch;

function apiError(status: number, code: string) {
  return { ok: false as const, error: { kind: 'api' as const, status, code } };
}

function setup() {
  const fake = createFakeStore();
  const net = createFakeConnectivity();
  const createPost = jest.fn<
    Promise<AuthApiResult<PostItem>>,
    Parameters<PostsApi['createPost']>
  >();
  const deletePost = jest.fn<
    Promise<AuthApiResult<void>>,
    Parameters<PostsApi['deletePost']>
  >();
  const postsApi = { createPost, deletePost } as unknown as PostsApi;
  const runner = createPostsSync(
    authorizedFetch,
    postsApi,
    fake.store,
    () => USER_ID,
    net.connectivity,
  );
  return { ...fake, runner, createPost, deletePost };
}

const createBody = {
  clientPostId: 'cp1',
  text: 'hello',
  visibility: 'PUBLIC' as const,
  media: [],
};

describe('createPostsSync', () => {
  it('creates a queued post and stores its server id', async () => {
    const t = setup();
    t.enqueue('POST_CREATE', createBody);
    t.createPost.mockResolvedValue({
      ok: true,
      data: { id: 'server-post-1' } as PostItem,
    });

    await t.runner.flush();

    expect(t.createPost).toHaveBeenCalledWith('token', createBody);
    expect(t.postStatus.get('cp1')).toEqual({
      status: 'sent',
      serverPostId: 'server-post-1',
      lastError: null,
    });
    expect(t.queue).toHaveLength(0);
  });

  it('records the error code when the server refuses the post', async () => {
    const t = setup();
    t.enqueue('POST_CREATE', createBody);
    t.createPost.mockResolvedValue(apiError(400, 'VALIDATION_ERROR'));

    await t.runner.flush();

    expect(t.postStatus.get('cp1')).toMatchObject({
      status: 'failed',
      lastError: 'VALIDATION_ERROR',
    });
  });

  it('keeps the post queued while the network is down', async () => {
    const t = setup();
    t.enqueue('POST_CREATE', createBody);
    t.createPost.mockResolvedValue({ ok: false, error: { kind: 'timeout' } });

    await t.runner.flush();

    expect(t.postStatus.size).toBe(0);
    expect(t.queue[0]).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('treats deleting a post that is already gone as done', async () => {
    const t = setup();
    t.enqueue('POST_DELETE', { postId: 'p1', clientPostId: 'cp1' });
    t.deletePost.mockResolvedValue(apiError(404, 'NOT_FOUND'));

    await t.runner.flush();

    expect(t.deletedPosts.has('cp1')).toBe(true);
    expect(t.queue).toHaveLength(0);
  });

  it('ignores message items in the shared queue', async () => {
    const t = setup();
    t.enqueue('MESSAGE_SEND', {});

    await t.runner.flush();

    expect(t.queue[0]?.status).toBe('pending');
  });
});
