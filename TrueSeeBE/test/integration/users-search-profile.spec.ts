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
import type { FeedPageDto } from '../../src/posts/posts.dto.js';
import type { UserSearchPage } from '../../src/users/users.service.js';
import { createTestApp } from './create-test-app.js';

interface Person {
  id: string;
  token: string;
  username: string;
}

describe('user search and profiles', () => {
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
    const username = `u_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
    await prisma.user.update({
      where: { id: user.id },
      data: { username, displayName: `Name ${username.toUpperCase()}` },
    });
    return { id: user.id, token: tokens.accessToken, username };
  }

  async function addPost(
    authorId: string,
    text: string,
    visibility: 'PUBLIC' | 'FOLLOWERS' = 'PUBLIC',
    createdAt?: Date,
  ): Promise<void> {
    await prisma.post.create({
      data: {
        authorId,
        clientPostId: randomUUID(),
        text,
        visibility,
        ...(createdAt ? { createdAt } : {}),
      },
    });
  }

  function get(person: Person, path: string): request.Test {
    return request(app.getHttpServer() as App)
      .get(`/api/v1/users${path}`)
      .set('Authorization', `Bearer ${person.token}`);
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

  it.each([
    ['username', (u: string) => u],
    ['username with @', (u: string) => `@${u}`],
    ['part of the display name in another case', (u: string) => `name ${u}`],
  ])('finds a person by %s', async (_label, toQuery) => {
    const q = encodeURIComponent(toQuery(author.username));
    const res = await get(stranger, `/search?q=${q}`).expect(200);
    const page = res.body as UserSearchPage;
    expect(page.items.map((u) => u.id)).toEqual([author.id]);
    expect(page.items[0]).not.toHaveProperty('email');
  });

  it('shows follower-only posts to followers, not to strangers', async () => {
    await addPost(author.id, 'public');
    await addPost(author.id, 'followers', 'FOLLOWERS');
    await addPost(stranger.id, 'someone else');
    const texts = async (viewer: Person): Promise<string[]> => {
      const res = await get(viewer, `/${author.id}/posts`).expect(200);
      return (res.body as FeedPageDto).items.map((p) => p.text).sort();
    };
    expect(await texts(follower)).toEqual(['followers', 'public']);
    expect(await texts(author)).toEqual(['followers', 'public']);
    expect(await texts(stranger)).toEqual(['public']);
  });

  it('pages through the posts of one person', async () => {
    const base = Date.now() - 10_000;
    for (const [i, text] of ['1', '2', '3'].entries()) {
      await addPost(author.id, text, 'PUBLIC', new Date(base + i * 1000));
    }
    const first = (await get(stranger, `/${author.id}/posts?limit=2`))
      .body as FeedPageDto;
    expect(first.items.map((p) => p.text)).toEqual(['3', '2']);
    const second = (
      await get(
        stranger,
        `/${author.id}/posts?limit=2&cursor=${first.nextCursor}`,
      )
    ).body as FeedPageDto;
    expect(second.items.map((p) => p.text)).toEqual(['1']);
    expect(second.nextCursor).toBeNull();
  });

  it('answers 404 for posts of an unknown person', async () => {
    await get(stranger, `/${randomUUID()}/posts`).expect(404);
  });
});
