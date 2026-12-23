import { describe, expect, it } from '@jest/globals';
import {
  computeAdaptiveAlpha,
  cosineSimilarity,
  engagementScore,
  jaccardSimilarity,
  recencyDecay,
  scorePostHybrid,
  scoreUserCandidate,
  tokenizeText,
} from '../../../src/recommendations/hybrid-scoring.js';

describe('hybrid-scoring', () => {
  describe('computeAdaptiveAlpha', () => {
    it('scales linearly from 0 (cold-start) to 0.65 (warm)', () => {
      expect(computeAdaptiveAlpha(-5)).toBe(0);
      expect(computeAdaptiveAlpha(0)).toBe(0);
      expect(computeAdaptiveAlpha(10)).toBeCloseTo(0.5, 6);
      expect(computeAdaptiveAlpha(20)).toBeCloseTo(0.65, 6);
      expect(computeAdaptiveAlpha(100)).toBeCloseTo(0.65, 6);
    });
  });

  describe('tokenizeText & cosineSimilarity', () => {
    it('normalizes case, drops punctuation and stopwords, and computes cosine similarity', () => {
      const a = tokenizeText(
        'Deepfake detection on-device with ONNX and mobile AI!',
      );
      const b = tokenizeText(
        'Mobile AI deepfake detection model using ONNX runtime',
      );
      const c = tokenizeText('Cooking pasta recipes tomato basil');

      expect(a.has('the')).toBe(false);
      expect(a.has('and')).toBe(false);
      expect(a.get('deepfake')).toBe(1);
      expect(cosineSimilarity(a, a)).toBeCloseTo(1, 6);
      expect(cosineSimilarity(a, b)).toBeGreaterThan(0.5);
      expect(cosineSimilarity(a, c)).toBe(0);
      expect(cosineSimilarity(new Map(), a)).toBe(0);
    });
  });

  describe('jaccardSimilarity', () => {
    it('handles empty, disjoint, and overlapping sets', () => {
      expect(jaccardSimilarity(new Set(), new Set())).toBe(0);
      expect(jaccardSimilarity(new Set(['a', 'b']), new Set(['c']))).toBe(0);
      expect(
        jaccardSimilarity(new Set(['a', 'b', 'c']), new Set(['b', 'c', 'd'])),
      ).toBeCloseTo(0.5, 6);
    });
  });

  describe('recencyDecay & engagementScore', () => {
    it('uses a 48-hour half-life for recency decay', () => {
      const now = new Date('2026-12-20T12:00:00Z');
      expect(recencyDecay(now, now)).toBeCloseTo(1, 6);
      expect(
        recencyDecay(new Date(now.getTime() - 48 * 3_600_000), now),
      ).toBeCloseTo(0.5, 6);
      expect(
        recencyDecay(new Date(now.getTime() - 96 * 3_600_000), now),
      ).toBeCloseTo(0.25, 6);
    });

    it('bounds engagement score within [0, 1] and rewards shares/comments higher than likes', () => {
      expect(engagementScore({ likes: 0, comments: 0, shares: 0 })).toBe(0);
      const likesOnly = engagementScore({ likes: 5, comments: 0, shares: 0 });
      const withShares = engagementScore({ likes: 0, comments: 0, shares: 5 });
      expect(withShares).toBeGreaterThan(likesOnly);
      expect(
        engagementScore({ likes: 1000, comments: 500, shares: 300 }),
      ).toBeLessThanOrEqual(1);
    });
  });

  describe('scorePostHybrid', () => {
    const now = new Date('2026-12-20T12:00:00Z');

    it('handles cold-start users with finite scores favoring fresh & engaging posts', () => {
      const freshEngaging = scorePostHybrid({
        viewerInteractionCount: 0,
        viewerTokens: new Map(),
        viewerFollowedIds: new Set(),
        viewerAuthorAffinity: new Set(),
        neighborWeights: new Map(),
        post: {
          authorId: 'u1',
          text: 'Exploring mobile security and photography',
          createdAt: new Date(now.getTime() - 2 * 3_600_000),
          likes: 20,
          comments: 8,
          shares: 5,
          engagedUserIds: new Set(['n1']),
        },
        now,
      });

      const oldQuiet = scorePostHybrid({
        viewerInteractionCount: 0,
        viewerTokens: new Map(),
        viewerFollowedIds: new Set(),
        viewerAuthorAffinity: new Set(),
        neighborWeights: new Map(),
        post: {
          authorId: 'u2',
          text: 'Old quiet post',
          createdAt: new Date(now.getTime() - 120 * 3_600_000),
          likes: 0,
          comments: 0,
          shares: 0,
          engagedUserIds: new Set(),
        },
        now,
      });

      expect(freshEngaging.mode).toBe('cold_start');
      expect(Number.isFinite(freshEngaging.score)).toBe(true);
      expect(freshEngaging.score).toBeGreaterThan(oldQuiet.score);
      expect(freshEngaging.score).toBeGreaterThan(0);
    });

    it('ranks topic-matched and neighbor-liked posts above newer unrelated posts for warm users', () => {
      const viewerTokens = tokenizeText(
        'Deepfake video forensics neural network ONNX mobile',
      );
      const neighborWeights = new Map([
        ['n1', 0.8],
        ['n2', 0.6],
      ]);

      const relevant = scorePostHybrid({
        viewerInteractionCount: 25,
        viewerTokens,
        viewerFollowedIds: new Set(['author_a']),
        viewerAuthorAffinity: new Set(['author_a']),
        neighborWeights,
        post: {
          authorId: 'author_a',
          text: 'New ONNX deepfake forensics benchmark on mobile video',
          createdAt: new Date(now.getTime() - 12 * 3_600_000),
          likes: 5,
          comments: 2,
          shares: 1,
          engagedUserIds: new Set(['n1', 'n2']),
        },
        now,
      });

      const unrelated = scorePostHybrid({
        viewerInteractionCount: 25,
        viewerTokens,
        viewerFollowedIds: new Set(['author_a']),
        viewerAuthorAffinity: new Set(['author_a']),
        neighborWeights,
        post: {
          authorId: 'author_z',
          text: 'Weekend hiking trip coffee sunrise',
          createdAt: new Date(now.getTime() - 1 * 3_600_000),
          likes: 5,
          comments: 2,
          shares: 1,
          engagedUserIds: new Set(),
        },
        now,
      });

      expect(relevant.mode).toBe('hybrid');
      expect(relevant.score).toBeGreaterThan(unrelated.score);
      expect(relevant.reason.length).toBeGreaterThan(0);
    });
  });

  describe('scoreUserCandidate', () => {
    it('prioritizes 2-hop mutual follows and shared interests with readable reasons', () => {
      const mutualAndShared = scoreUserCandidate({
        viewerProfile: {
          category: 'Security',
          location: 'Da Nang',
          work: 'VKU',
        },
        candidate: {
          category: 'Security',
          location: 'Da Nang',
          work: 'VKU',
          mutualCount: 2,
          coLikedPostsCount: 3,
          followersCount: 15,
        },
      });

      const popularOnly = scoreUserCandidate({
        viewerProfile: {
          category: 'Security',
          location: 'Da Nang',
          work: 'VKU',
        },
        candidate: {
          category: 'Travel',
          location: 'Hanoi',
          work: 'Other',
          mutualCount: 0,
          coLikedPostsCount: 0,
          followersCount: 40,
        },
      });

      expect(mutualAndShared.mutualCount).toBe(2);
      expect(mutualAndShared.score).toBeGreaterThan(popularOnly.score);
      expect(mutualAndShared.reason).toBe('2 mutual connections');
      expect(popularOnly.reason).toBe('Popular creator');
    });

    it('uses singular mutual connection phrasing and shared interests fallback', () => {
      const oneMutual = scoreUserCandidate({
        viewerProfile: { category: null, location: null, work: null },
        candidate: {
          category: null,
          location: null,
          work: null,
          mutualCount: 1,
          coLikedPostsCount: 0,
          followersCount: 2,
        },
      });
      expect(oneMutual.reason).toBe('1 mutual connection');

      const sharedOnly = scoreUserCandidate({
        viewerProfile: { category: 'AI', location: null, work: null },
        candidate: {
          category: 'ai',
          location: null,
          work: null,
          mutualCount: 0,
          coLikedPostsCount: 2,
          followersCount: 1,
        },
      });
      expect(sharedOnly.reason).toBe('Shared interests');
    });

    it('boosts reciprocal followers with "Follows you" while keeping mutual connections highest priority', () => {
      const neutral = scoreUserCandidate({
        viewerProfile: { category: null, location: null, work: null },
        candidate: {
          category: null,
          location: null,
          work: null,
          mutualCount: 0,
          coLikedPostsCount: 0,
          followersCount: 1,
          followsViewer: false,
          postsCount: 0,
        },
      });
      const follower = scoreUserCandidate({
        viewerProfile: { category: null, location: null, work: null },
        candidate: {
          category: null,
          location: null,
          work: null,
          mutualCount: 0,
          coLikedPostsCount: 0,
          followersCount: 1,
          followsViewer: true,
          postsCount: 3,
        },
      });
      const followerWithMutuals = scoreUserCandidate({
        viewerProfile: { category: null, location: null, work: null },
        candidate: {
          category: null,
          location: null,
          work: null,
          mutualCount: 2,
          coLikedPostsCount: 0,
          followersCount: 1,
          followsViewer: true,
          postsCount: 3,
        },
      });

      expect(follower.score).toBeGreaterThan(neutral.score);
      expect(follower.reason).toBe('Follows you');
      expect(followerWithMutuals.score).toBeGreaterThan(follower.score);
      expect(followerWithMutuals.reason).toBe('2 mutual connections');
    });
  });
});
