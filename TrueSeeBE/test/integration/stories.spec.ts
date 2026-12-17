import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { SessionService } from '../../src/auth/session.service.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import type { StoryDto, StoryFeedDto } from '../../src/stories/stories.dto.js';
import { createTestApp } from './create-test-app.js';

interface Person {
  id: string;
  token: string;
}

type Method = 'get' | 'post' | 'put' | 'delete';

describe('stories', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let author: Person;
  let follower: Person;
  let stranger: Person;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createPerson(): Promise<Person> {
    const { user, tokens } = await app
      .get(SessionService)
      .createUserWithSession(`${randomUUID()}@example.test`, 'unused');
    return { id: user.id, token: tokens.accessToken };
  }

  beforeEach(async () => {
    author = await createPerson();
    follower = await createPerson();
    stranger = await createPerson();
    await prisma.follow.create({
      data: { followerId: follower.id, followingId: author.id },
    });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [author.id, follower.id, stranger.id] } },
    });
  });

  function send(
    person: Person,
    method: Method,
    path = '',
    body?: object,
  ): request.Test {
    return request(app.getHttpServer() as App)
      [method](`/api/v1/stories${path}`)
      .set('Authorization', `Bearer ${person.token}`)
      .send(body);
  }

  const photo = (extra: object = {}): object => ({
    clientStoryId: randomUUID(),
    mediaType: 'IMAGE',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/a.jpg',
    ...extra,
  });

  async function share(extra: object = {}): Promise<StoryDto> {
    const res = await send(author, 'post', '', photo(extra)).expect(201);
    return res.body as StoryDto;
  }

  async function feed(person: Person): Promise<StoryFeedDto['items']> {
    const res = await send(person, 'get').expect(200);
    return (res.body as StoryFeedDto).items;
  }

  it('shows a story to its author and followers only, oldest first', async () => {
    const first = await share({ caption: '  Golden hour  ', location: '' });
    const second = await share();
    expect(first).toMatchObject({ caption: 'Golden hour', location: null });

    for (const person of [author, follower]) {
      const groups = await feed(person);
      expect(groups).toHaveLength(1);
      expect(groups[0]?.author.id).toBe(author.id);
      expect(groups[0]?.stories.map((s) => s.id)).toEqual([
        first.id,
        second.id,
      ]);
    }
    expect(await feed(stranger)).toEqual([]);
    await send(stranger, 'post', `/${first.id}/view`).expect(404);
  });

  it('does not create a second story when a request is retried', async () => {
    const body = photo();
    const a = await send(author, 'post', '', body).expect(201);
    const b = await send(author, 'post', '', body).expect(201);
    expect((b.body as StoryDto).id).toBe((a.body as StoryDto).id);
  });

  it('counts each viewer once and shows counts to the author only', async () => {
    const { id } = await share();
    expect((await feed(follower))[0]?.stories[0]?.isSeen).toBe(false);
    await send(follower, 'post', `/${id}/view`).expect(204);
    await send(follower, 'post', `/${id}/view`).expect(204);
    await send(author, 'post', `/${id}/view`).expect(204);

    const seen = (await feed(follower))[0]?.stories[0];
    expect(seen).toMatchObject({ isSeen: true, viewsCount: null });
    const own = (await feed(author))[0]?.stories[0];
    expect(own).toMatchObject({ viewsCount: 1, reactionsCount: 0 });
  });

  it('replaces and removes a reaction', async () => {
    const { id } = await share();
    await send(follower, 'put', `/${id}/reaction`, { emoji: '👍' }).expect(204);
    await send(follower, 'put', `/${id}/reaction`, { emoji: '🔥' }).expect(204);
    expect((await feed(follower))[0]?.stories[0]?.myReaction).toBe('🔥');
    expect((await feed(author))[0]?.stories[0]?.reactionsCount).toBe(1);
    await send(follower, 'delete', `/${id}/reaction`).expect(204);
    expect((await feed(follower))[0]?.stories[0]?.myReaction).toBeNull();

    await send(author, 'put', `/${id}/reaction`, { emoji: '👍' }).expect(403);
    await send(follower, 'put', `/${id}/reaction`, { emoji: 'x' }).expect(400);
  });

  it('hides expired stories', async () => {
    const { id } = await share();
    await prisma.story.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await feed(follower)).toEqual([]);
    await send(follower, 'post', `/${id}/view`).expect(404);
  });

  it('lets only the author delete', async () => {
    const { id } = await share();
    await send(follower, 'delete', `/${id}`).expect(404);
    await send(author, 'delete', `/${id}`).expect(204);
    expect(await feed(author)).toEqual([]);
  });

  it('puts my stories first, then unseen, then seen', async () => {
    const other = await createPerson();
    await prisma.follow.create({
      data: { followerId: follower.id, followingId: other.id },
    });
    const { id } = await share();
    await send(other, 'post', '', photo()).expect(201);
    await send(follower, 'post', '', photo()).expect(201);
    const order = async (): Promise<string[]> =>
      (await feed(follower)).map((g) => g.author.id);
    expect(await order()).toEqual([follower.id, other.id, author.id]);
    const otherStory = (await feed(follower))[1]?.stories[0]?.id;
    await send(follower, 'post', `/${otherStory}/view`).expect(204);
    expect(await order()).toEqual([follower.id, author.id, other.id]);
    expect(id).toBeDefined();
    await prisma.user.delete({ where: { id: other.id } });
  });

  it('checks the video length and the media address', async () => {
    const video = { mediaType: 'VIDEO' };
    const code = async (extra: object): Promise<unknown> => {
      const res = await send(author, 'post', '', photo(extra)).expect(400);
      return (res.body as { error: { code: string } }).error.code;
    };
    expect(await code(video)).toBe('VIDEO_DURATION_MISSING');
    expect(await code({ ...video, durationSeconds: 31 })).toBe(
      'VIDEO_DURATION_EXCEEDED',
    );
    expect(await code({ mediaUrl: 'http://example.test/a.jpg' })).toBe(
      'VALIDATION_FAILED',
    );
    expect(await code({ caption: 'x'.repeat(151) })).toBe('VALIDATION_FAILED');
  });
});
