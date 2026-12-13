import {
  createPostsSync,
  type QueuedPostEvent,
} from '../../src/application/postsSync';
import type { UploadPostMedia } from '../../src/application/postMediaUpload';
import type { AuthorizedOutcome } from '../../src/infrastructure/authorizedFetch';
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
  const upload = jest.fn<
    Promise<AuthorizedOutcome<string>>,
    Parameters<UploadPostMedia>
  >((source) =>
    Promise.resolve({ kind: 'ok', data: `https://cdn/${source.uri.length}` }),
  );
  const runner = createPostsSync(
    authorizedFetch,
    postsApi,
    fake.store,
    () => USER_ID,
    net.connectivity,
    upload,
  );
  const events: QueuedPostEvent[] = [];
  runner.subscribe((e) => events.push(e));
  return { ...fake, runner, createPost, deletePost, upload, events };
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

  it('uploads offline attachments first, then creates the post with their URLs', async () => {
    const t = setup();
    t.postMedia.set('cp1', [
      {
        id: 'm1',
        clientPostId: 'cp1',
        userId: USER_ID,
        mediaType: 'IMAGE',
        localUri: 'data:image/jpeg;base64,AAAA',
        remoteUrl: null,
        durationSeconds: null,
      },
      {
        id: 'm2',
        clientPostId: 'cp1',
        userId: USER_ID,
        mediaType: 'VIDEO',
        localUri: 'file:///cache/clip.mp4',
        remoteUrl: null,
        durationSeconds: 12,
      },
    ]);
    t.enqueue('POST_CREATE', {
      clientPostId: 'cp1',
      text: 'trip',
      visibility: 'PUBLIC',
    });
    t.upload
      .mockResolvedValueOnce({ kind: 'ok', data: 'https://cdn/photo.jpg' })
      .mockResolvedValueOnce({ kind: 'ok', data: 'https://cdn/clip.mp4' });
    const post = { id: 'server-1', clientPostId: 'cp1' } as PostItem;
    t.createPost.mockResolvedValue({ ok: true, data: post });

    await t.runner.flush();

    expect(t.upload.mock.calls.map(([source]) => source)).toEqual([
      { mediaType: 'IMAGE', uri: 'data:image/jpeg;base64,AAAA' },
      { mediaType: 'VIDEO', uri: 'file:///cache/clip.mp4' },
    ]);
    expect(t.createPost).toHaveBeenCalledWith('token', {
      clientPostId: 'cp1',
      text: 'trip',
      visibility: 'PUBLIC',
      media: [
        { mediaType: 'IMAGE', url: 'https://cdn/photo.jpg' },
        {
          mediaType: 'VIDEO',
          url: 'https://cdn/clip.mp4',
          durationSeconds: 12,
        },
      ],
    });
    // Local copies are dropped once the post exists on the server.
    expect(t.postMedia.get('cp1')?.map((m) => m.localUri)).toEqual([
      null,
      null,
    ]);
    expect(t.events).toEqual([{ kind: 'sent', clientPostId: 'cp1', post }]);
  });

  it('does not upload an attachment again after a later step fails', async () => {
    const t = setup();
    t.postMedia.set('cp1', [
      {
        id: 'm1',
        clientPostId: 'cp1',
        userId: USER_ID,
        mediaType: 'IMAGE',
        localUri: 'data:image/jpeg;base64,AAAA',
        remoteUrl: null,
        durationSeconds: null,
      },
    ]);
    t.enqueue('POST_CREATE', { clientPostId: 'cp1', text: 'x' });
    t.upload.mockResolvedValueOnce({ kind: 'ok', data: 'https://cdn/a.jpg' });
    t.createPost
      .mockResolvedValueOnce({ ok: false, error: { kind: 'network' } })
      .mockResolvedValueOnce({ ok: true, data: { id: 's1' } as PostItem });

    await t.runner.flush();
    expect(t.postMedia.get('cp1')?.[0]?.remoteUrl).toBe('https://cdn/a.jpg');
    await t.runner.flush();

    expect(t.upload).toHaveBeenCalledTimes(1);
    expect(t.queue).toHaveLength(0);
  });

  it('keeps the post queued while an upload cannot reach the media host', async () => {
    const t = setup();
    t.postMedia.set('cp1', [
      {
        id: 'm1',
        clientPostId: 'cp1',
        userId: USER_ID,
        mediaType: 'IMAGE',
        localUri: 'data:image/jpeg;base64,AAAA',
        remoteUrl: null,
        durationSeconds: null,
      },
    ]);
    t.enqueue('POST_CREATE', { clientPostId: 'cp1', text: 'x' });
    t.upload.mockResolvedValueOnce({ kind: 'offline' });

    await t.runner.flush();

    expect(t.createPost).not.toHaveBeenCalled();
    expect(t.queue[0]).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('reports a post it gave up on', async () => {
    const t = setup();
    t.enqueue('POST_CREATE', createBody);
    t.createPost.mockResolvedValue(apiError(400, 'VALIDATION_ERROR'));

    await t.runner.flush();

    expect(t.events).toEqual([
      { kind: 'failed', clientPostId: 'cp1', reason: 'VALIDATION_ERROR' },
    ]);
  });
});
