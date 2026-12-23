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
import type {
  RecommendedFeedPageDto,
  RecommendedUsersResponseDto,
} from '../../src/recommendations/recommendations.dto.js';
import { createTestApp } from './create-test-app.js';

interface Person {
  id: string;
  token: string;
  username: string;
}

describe('hybrid recommendations', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let coldViewer: Person;
  let warmViewer: Person;
  let friend: Person;
  let twoHopTarget: Person;
  let stranger: Person;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createPerson(
    extra: Partial<{ category: string; location: string; work: string }> = {},
  ): Promise<Person> {
    const { user, tokens } = await app
      .get(SessionService)
      .createUserWithSession(`${randomUUID()}@example.test`, 'unused');
    const username = `r_${randomUUID().replaceAll('-', '').slice(0, 18)}`;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        username,
        displayName: `User ${username.toUpperCase()}`,
        ...extra,
      },
    });
    return { id: user.id, token: tokens.accessToken, username };
  }

  async function addPost(
    authorId: string,
    text: string,
    visibility: 'PUBLIC' | 'FOLLOWERS' = 'PUBLIC',
    engagementBoostLikes = 0,
  ): Promise<{ id: string }> {
    return prisma.post.create({
      data: {
        authorId,
        clientPostId: randomUUID(),
        text,
        visibility,
        engagementBoostLikes,
      },
      select: { id: true },
    });
  }

  beforeEach(async () => {
    coldViewer = await createPerson();
    warmViewer = await createPerson({
      category: 'Security',
      location: 'Da Nang',
      work: 'VKU',
    });
    friend = await createPerson({
      category: 'Security',
      location: 'Da Nang',
      work: 'VKU',
    });
    twoHopTarget = await createPerson({
      category: 'Security',
      location: 'Da Nang',
      work: 'VKU',
    });
    stranger = await createPerson({
      category: 'Cooking',
      location: 'Hanoi',
      work: 'Kitchen',
    });

    // warmViewer -> friend -> twoHopTarget (2-hop mutual follow)
    await prisma.follow.createMany({
      data: [
        { followerId: warmViewer.id, followingId: friend.id },
        { followerId: friend.id, followingId: twoHopTarget.id },
      ],
    });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: {
        id: {
          in: [
            coldViewer.id,
            warmViewer.id,
            friend.id,
            twoHopTarget.id,
            stranger.id,
          ],
        },
      },
    });
  });

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer() as App)
      .get('/api/v1/recommendations/feed')
      .expect(401);
    await request(app.getHttpServer() as App)
      .get('/api/v1/recommendations/users')
      .expect(401);
  });

  it('returns cold_start public feed and strictly hides FOLLOWERS posts from non-followers', async () => {
    const publicPost = await addPost(
      stranger.id,
      'Public post about mobile architecture',
      'PUBLIC',
      5,
    );
    const privatePost = await addPost(
      friend.id,
      'Secret followers-only deepfake report',
      'FOLLOWERS',
      500,
    );

    const coldRes = await request(app.getHttpServer() as App)
      .get('/api/v1/recommendations/feed?limit=50')
      .set('Authorization', `Bearer ${coldViewer.token}`)
      .expect(200);
    const coldBody = coldRes.body as RecommendedFeedPageDto;
    expect(coldBody.mode).toBe('cold_start');
    expect(coldBody.items.some((p) => p.id === publicPost.id)).toBe(true);
    expect(coldBody.items.some((p) => p.id === privatePost.id)).toBe(false);

    // A follower DOES see the FOLLOWERS post.
    const warmRes = await request(app.getHttpServer() as App)
      .get('/api/v1/recommendations/feed?limit=50')
      .set('Authorization', `Bearer ${warmViewer.token}`)
      .expect(200);
    const warmBody = warmRes.body as RecommendedFeedPageDto;
    expect(warmBody.mode).toBe('hybrid');
    expect(warmBody.items.some((p) => p.id === privatePost.id)).toBe(true);
  });

  it('ranks topic-matched and neighbor-liked posts higher for warm users', async () => {
    const seedLiked = await addPost(
      friend.id,
      'ONNX deepfake detection mobile forensics benchmark',
      'PUBLIC',
    );
    const matchedPost = await addPost(
      twoHopTarget.id,
      'Calibrating deepfake forensics ONNX model on mobile',
      'PUBLIC',
      2,
    );
    const unrelatedPost = await addPost(
      stranger.id,
      'Baking sourdough bread weekend recipe',
      'PUBLIC',
      2,
    );

    await prisma.postLike.createMany({
      data: [
        { postId: seedLiked.id, userId: warmViewer.id },
        { postId: seedLiked.id, userId: friend.id },
        { postId: matchedPost.id, userId: friend.id },
      ],
    });

    const res = await request(app.getHttpServer() as App)
      .get('/api/v1/recommendations/feed?limit=50')
      .set('Authorization', `Bearer ${warmViewer.token}`)
      .expect(200);
    const body = res.body as RecommendedFeedPageDto;
    const matchedIdx = body.items.findIndex((p) => p.id === matchedPost.id);
    const unrelatedIdx = body.items.findIndex((p) => p.id === unrelatedPost.id);

    expect(body.mode).toBe('hybrid');
    expect(matchedIdx).toBeGreaterThanOrEqual(0);
    expect(unrelatedIdx).toBeGreaterThanOrEqual(0);
    expect(matchedIdx).toBeLessThan(unrelatedIdx);
  });

  it('excludes self and already-followed users while surfacing 2-hop mutual connections', async () => {
    const res = await request(app.getHttpServer() as App)
      .get('/api/v1/recommendations/users?limit=30')
      .set('Authorization', `Bearer ${warmViewer.token}`)
      .expect(200);
    const body = res.body as RecommendedUsersResponseDto;
    const ids = body.items.map((u) => u.id);

    expect(ids).not.toContain(warmViewer.id);
    expect(ids).not.toContain(friend.id);

    const mutualItem = body.items.find((u) => u.id === twoHopTarget.id);
    expect(mutualItem).toBeDefined();
    expect(mutualItem?.mutualCount).toBe(1);
    expect(mutualItem?.reason).toContain('mutual connection');
  });

  it('excludes unnamed incomplete users and surfaces reciprocal followers as "Follows you"', async () => {
    const { user: ghostUser } = await app
      .get(SessionService)
      .createUserWithSession(`${randomUUID()}@example.test`, 'unused');
    const reciprocal = await createPerson();
    await prisma.follow.create({
      data: { followerId: reciprocal.id, followingId: coldViewer.id },
    });

    try {
      const res = await request(app.getHttpServer() as App)
        .get('/api/v1/recommendations/users?limit=30')
        .set('Authorization', `Bearer ${coldViewer.token}`)
        .expect(200);
      const body = res.body as RecommendedUsersResponseDto;
      const ids = body.items.map((u) => u.id);

      expect(ids).not.toContain(ghostUser.id);
      const recItem = body.items.find((u) => u.id === reciprocal.id);
      expect(recItem).toBeDefined();
      expect(recItem?.reason).toBe('Follows you');
    } finally {
      await prisma.user.deleteMany({
        where: { id: { in: [ghostUser.id, reciprocal.id] } },
      });
    }
  });
});
