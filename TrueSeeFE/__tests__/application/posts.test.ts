import { createPostsUseCases } from '../../src/application/posts';
import type {
  MediaPicker,
  MediaUploader,
} from '../../src/application/mediaPorts';
import type { AuthorizedFetch } from '../../src/infrastructure/authorizedFetch';
import type { AuthApiResult } from '../../src/infrastructure/authApi';
import type { PostsApi } from '../../src/infrastructure/postsApi';
import type { UploadsApi } from '../../src/infrastructure/uploadsApi';
import type { FeedPage, PostItem } from '../../src/domain/post';
import { createFakeStore, USER_ID } from './syncFakes';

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

const NETWORK_DOWN = {
  ok: false as const,
  error: { kind: 'network' as const },
};
const SIGNATURE = {
  ok: true as const,
  data: {
    cloudName: 'c',
    apiKey: 'k',
    timestamp: 1,
    signature: 's',
    folder: 'f',
    publicId: 'p',
    uploadUrl: 'https://upload',
  },
};

const AUTHOR = {
  id: USER_ID,
  username: 'me',
  displayName: 'Me',
  avatarUrl: null,
};

function serverPost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'server-1',
    clientPostId: 'cp-server',
    text: 'hi',
    visibility: 'PUBLIC',
    author: AUTHOR,
    media: [],
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    isLikedByMe: false,
    recentComments: [],
    createdAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

function setup() {
  const fake = createFakeStore();
  const postsApi = {
    createPost: jest.fn<
      Promise<AuthApiResult<PostItem>>,
      Parameters<PostsApi['createPost']>
    >(() => Promise.resolve({ ok: true, data: serverPost() })),
    updatePost: jest.fn<
      Promise<AuthApiResult<PostItem>>,
      Parameters<PostsApi['updatePost']>
    >(() => Promise.resolve(NETWORK_DOWN)),
    deletePost: jest.fn<
      Promise<AuthApiResult<void>>,
      Parameters<PostsApi['deletePost']>
    >(() => Promise.resolve(NETWORK_DOWN)),
    feed: jest.fn<
      Promise<AuthApiResult<FeedPage>>,
      Parameters<PostsApi['feed']>
    >(() =>
      Promise.resolve({
        ok: true,
        data: { items: [serverPost()], nextCursor: 'next' },
      }),
    ),
    userPosts: jest.fn<
      Promise<AuthApiResult<FeedPage>>,
      Parameters<PostsApi['userPosts']>
    >(() =>
      Promise.resolve({
        ok: true,
        data: { items: [serverPost()], nextCursor: 'next' },
      }),
    ),
  };
  const uploadsApi = {
    createPostMediaSignature: jest.fn(() => Promise.resolve(SIGNATURE)),
    createPostVideoSignature: jest.fn(() => Promise.resolve(SIGNATURE)),
  };
  const uploader = {
    upload: jest.fn<
      ReturnType<MediaUploader['upload']>,
      Parameters<MediaUploader['upload']>
    >(() => Promise.resolve({ ok: true, secureUrl: 'https://cdn/photo.jpg' })),
  };
  const pickVideo = jest.fn<
    ReturnType<MediaPicker['pickVideo']>,
    Parameters<MediaPicker['pickVideo']>
  >(() => Promise.resolve({ kind: 'cancelled' }));
  const picker: MediaPicker = {
    pickImage: () =>
      Promise.resolve({
        kind: 'picked',
        media: { uri: 'file:///p.png', mimeType: 'image/png', base64: 'QUJD' },
      }),
    pickVideo,
  };
  const posts = createPostsUseCases({
    authorizedFetch,
    postsApi: postsApi as unknown as PostsApi,
    uploadsApi: uploadsApi as unknown as UploadsApi,
    picker,
    uploader,
    store: fake.store,
    getUserId: () => USER_ID,
    getAuthor: () => AUTHOR,
  });
  return { ...fake, posts, postsApi, uploadsApi, uploader, pickVideo };
}

describe('createPostsUseCases', () => {
  it('picks a composer video without uploading, up to 30 s', async () => {
    const t = setup();
    await expect(t.posts.pickPostVideo()).resolves.toEqual({
      kind: 'cancelled',
    });

    const pick = (durationSeconds: number | null) =>
      t.pickVideo.mockResolvedValueOnce({
        kind: 'picked',
        media: { uri: 'file:///v.mp4', durationSeconds },
      });
    pick(5);
    await expect(t.posts.pickPostVideo()).resolves.toEqual({
      kind: 'ok',
      data: { url: 'file:///v.mp4', durationSeconds: 5 },
    });
    pick(31);
    expect((await t.posts.pickPostVideo()).kind).toBe('error');
    pick(null);
    expect((await t.posts.pickPostVideo()).kind).toBe('error');
    expect(t.uploader.upload).not.toHaveBeenCalled();
  });

  it('uploads a video and sends its length with the post', async () => {
    const t = setup();
    await t.posts.createPost('clip', 'PUBLIC', [
      { mediaType: 'VIDEO', url: 'file:///v.mp4', durationSeconds: 5 },
    ]);
    expect(t.uploadsApi.createPostVideoSignature).toHaveBeenCalled();
    expect(t.postsApi.createPost.mock.calls[0]?.[1].media).toEqual([
      {
        mediaType: 'VIDEO',
        url: 'https://cdn/photo.jpg',
        durationSeconds: 5,
      },
    ]);
  });

  it('picks a composer photo as a data URI without uploading', async () => {
    const t = setup();

    await expect(t.posts.pickPostImage()).resolves.toEqual({
      kind: 'ok',
      data: 'data:image/png;base64,QUJD',
    });
    expect(t.uploader.upload).not.toHaveBeenCalled();
  });

  it('uploads picked photos when posting online', async () => {
    const t = setup();

    const out = await t.posts.createPost('hello', 'PUBLIC', [
      { mediaType: 'IMAGE', url: 'data:image/png;base64,QUJD' },
    ]);

    expect(out.kind).toBe('ok');
    expect(t.uploader.upload).toHaveBeenCalledWith(SIGNATURE.data, {
      kind: 'dataUri',
      dataUri: 'data:image/png;base64,QUJD',
    });
    const body = t.postsApi.createPost.mock.calls[0]?.[1];
    expect(body?.media).toEqual([
      { mediaType: 'IMAGE', url: 'https://cdn/photo.jpg' },
    ]);
    expect(t.queue).toHaveLength(0);
  });

  it('queues a photo post with its local file when offline', async () => {
    const t = setup();
    t.uploadsApi.createPostMediaSignature.mockResolvedValueOnce(
      NETWORK_DOWN as never,
    );

    const out = await t.posts.createPost('hello', 'FOLLOWERS', [
      { mediaType: 'IMAGE', url: 'data:image/png;base64,QUJD' },
    ]);

    expect(out).toMatchObject({
      kind: 'ok',
      data: {
        text: 'hello',
        syncStatus: 'queued',
        author: AUTHOR,
        media: [{ url: 'data:image/png;base64,QUJD' }],
      },
    });
    expect(t.postsApi.createPost).not.toHaveBeenCalled();
    const clientPostId = out.kind === 'ok' ? out.data.clientPostId! : '';
    expect(t.postMedia.get(clientPostId)).toEqual([
      expect.objectContaining({
        mediaType: 'IMAGE',
        localUri: 'data:image/png;base64,QUJD',
        remoteUrl: null,
      }),
    ]);
    expect(t.queue).toEqual([
      expect.objectContaining({
        opType: 'POST_CREATE',
        payloadJson: JSON.stringify({
          clientPostId,
          text: 'hello',
          visibility: 'FOLLOWERS',
        }),
      }),
    ]);
  });

  it('keeps an attachment that already uploaded when the post itself is queued', async () => {
    const t = setup();
    t.postsApi.createPost.mockResolvedValueOnce(NETWORK_DOWN);

    const out = await t.posts.createPost('hello', 'PUBLIC', [
      { mediaType: 'IMAGE', url: 'data:image/png;base64,QUJD' },
    ]);

    const clientPostId = out.kind === 'ok' ? out.data.clientPostId! : '';
    expect(t.postMedia.get(clientPostId)?.[0]).toMatchObject({
      localUri: null,
      remoteUrl: 'https://cdn/photo.jpg',
    });
  });

  it('lists queued posts at the top of the first feed page only', async () => {
    const t = setup();
    t.postsApi.createPost.mockResolvedValueOnce(NETWORK_DOWN);
    const queued = await t.posts.createPost('offline', 'PUBLIC', []);
    const queuedId = queued.kind === 'ok' ? queued.data.id : '';

    const first = await t.posts.loadFeed();
    const next = await t.posts.loadFeed('next');

    expect(first.kind === 'ok' && first.data.items.map((p) => p.id)).toEqual([
      queuedId,
      'server-1',
    ]);
    expect(next.kind === 'ok' && next.data.items.map((p) => p.id)).toEqual([
      'server-1',
    ]);
  });

  it('lists queued posts on my own profile, not on other profiles', async () => {
    const t = setup();
    t.postsApi.createPost.mockResolvedValueOnce(NETWORK_DOWN);
    const queued = await t.posts.createPost('offline', 'PUBLIC', []);
    const queuedId = queued.kind === 'ok' ? queued.data.id : '';

    const mine = await t.posts.loadUserPosts(USER_ID);
    const other = await t.posts.loadUserPosts('someone');

    expect(mine.kind === 'ok' && mine.data.items.map((p) => p.id)).toEqual([
      queuedId,
      'server-1',
    ]);
    expect(other.kind === 'ok' && other.data.items.map((p) => p.id)).toEqual([
      'server-1',
    ]);
    expect(t.postsApi.userPosts).toHaveBeenLastCalledWith(
      'token',
      'someone',
      undefined,
    );
  });

  it('does not list a queued post twice once the server has it', async () => {
    const t = setup();
    t.postsApi.createPost.mockResolvedValueOnce(NETWORK_DOWN);
    const queued = await t.posts.createPost('offline', 'PUBLIC', []);
    const clientPostId = queued.kind === 'ok' ? queued.data.clientPostId : '';
    t.postsApi.feed.mockResolvedValueOnce({
      ok: true,
      data: { items: [serverPost({ clientPostId })], nextCursor: null },
    });

    const feed = await t.posts.loadFeed();

    expect(feed.kind === 'ok' && feed.data.items).toHaveLength(1);
  });

  it('queues an edit made offline and shows it at once', async () => {
    const t = setup();
    const current = serverPost();

    const out = await t.posts.updatePost(
      'server-1',
      { text: 'edited' },
      current,
    );

    expect(out).toEqual({ kind: 'ok', data: { ...current, text: 'edited' } });
    expect(t.queue[0]).toMatchObject({ opType: 'POST_UPDATE' });
    expect(JSON.parse(t.queue[0]!.payloadJson)).toEqual({
      postId: 'server-1',
      clientPostId: 'cp-server',
      body: { text: 'edited' },
    });
  });

  it('queues a delete made offline', async () => {
    const t = setup();

    await expect(t.posts.deletePost('server-1')).resolves.toEqual({
      kind: 'ok',
      data: undefined,
    });
    expect(t.queue[0]).toMatchObject({ opType: 'POST_DELETE' });
  });

  it('reports a rejected upload instead of queuing it', async () => {
    const t = setup();
    t.uploader.upload.mockResolvedValueOnce({
      ok: false,
      reason: 'rejected',
      message: 'bad file',
    });

    const out = await t.posts.createPost('x', 'PUBLIC', [
      { mediaType: 'IMAGE', url: 'data:image/png;base64,QUJD' },
    ]);

    expect(out).toEqual({ kind: 'error', message: 'Upload failed.' });
    expect(t.queue).toHaveLength(0);
  });
});
