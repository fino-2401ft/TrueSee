export type RecommendationMode = 'hybrid' | 'cold_start';

export const HYBRID_MAX_ALPHA = 0.65;
export const HYBRID_WARM_INTERACTIONS = 20;
export const DEFAULT_HALF_LIFE_HOURS = 48;

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'are',
  'but',
  'not',
  'you',
  'all',
  'can',
  'her',
  'was',
  'one',
  'our',
  'out',
  'day',
  'get',
  'has',
  'him',
  'his',
  'how',
  'its',
  'may',
  'new',
  'now',
  'old',
  'see',
  'two',
  'way',
  'who',
  'did',
  'this',
  'that',
  'with',
  'from',
  'have',
  'been',
  'were',
  'what',
  'when',
  'your',
  'into',
  'just',
  'about',
  'more',
  'also',
  'very',
  'will',
  'some',
  'than',
  'then',
  'them',
  'they',
]);

export interface PostScoringCandidate {
  authorId: string;
  text: string;
  createdAt: Date;
  likes: number;
  comments: number;
  shares: number;
  engagedUserIds: ReadonlySet<string>;
}

export interface PostScoringInput {
  viewerInteractionCount: number;
  viewerTokens: ReadonlyMap<string, number>;
  viewerFollowedIds: ReadonlySet<string>;
  viewerAuthorAffinity: ReadonlySet<string>;
  neighborWeights: ReadonlyMap<string, number>;
  post: PostScoringCandidate;
  now: Date;
}

export interface PostScoringResult {
  score: number;
  reason: string;
  mode: RecommendationMode;
}

export interface UserProfileMetadata {
  category: string | null;
  location: string | null;
  work: string | null;
}

export interface UserScoringCandidate extends UserProfileMetadata {
  mutualCount: number;
  coLikedPostsCount: number;
  followersCount: number;
  followsViewer?: boolean;
  postsCount?: number;
}

export interface UserScoringInput {
  viewerProfile: UserProfileMetadata;
  candidate: UserScoringCandidate;
}

export interface UserScoringResult {
  score: number;
  mutualCount: number;
  reason: string;
}

/**
 * Adaptive collaborative weight: 0 for brand-new (cold-start) accounts,
 * rising linearly to 0.65 once the viewer reaches 20 interactions.
 */
export function computeAdaptiveAlpha(interactionCount: number): number {
  const safe = Math.max(0, interactionCount);
  return Math.min(HYBRID_MAX_ALPHA, safe / HYBRID_WARM_INTERACTIONS);
}

/** Lowercases, splits on Unicode letters/digits, drops stopwords and 1-char tokens. */
export function tokenizeText(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const matches = text.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!matches) return counts;
  for (const token of matches) {
    if (token.length < 2 || STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

export function cosineSimilarity(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>,
): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, va] of a) {
    normA += va * va;
    const vb = b.get(k);
    if (vb !== undefined) dot += va * vb;
  }
  for (const vb of b.values()) normB += vb * vb;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function jaccardSimilarity(
  a: ReadonlySet<string>,
  b: ReadonlySet<string>,
): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function recencyDecay(
  createdAt: Date,
  now: Date,
  halfLifeHours: number = DEFAULT_HALF_LIFE_HOURS,
): number {
  const ageHours = Math.max(
    0,
    (now.getTime() - createdAt.getTime()) / 3_600_000,
  );
  return Math.pow(2, -ageHours / halfLifeHours);
}

export function engagementScore(counts: {
  likes: number;
  comments: number;
  shares: number;
}): number {
  const weighted =
    Math.max(0, counts.likes) +
    2 * Math.max(0, counts.comments) +
    3 * Math.max(0, counts.shares);
  return Math.min(1, Math.log1p(weighted) / Math.log(51));
}

function normalizedEquals(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  return na.length > 0 && na === nb;
}

/**
 * Combines Content-Based similarity, recency decay, engagement, and neighbor-based
 * Collaborative Filtering using the adaptive alpha weight.
 */
export function scorePostHybrid(input: PostScoringInput): PostScoringResult {
  const alpha = computeAdaptiveAlpha(input.viewerInteractionCount);
  const mode: RecommendationMode = alpha > 0 ? 'hybrid' : 'cold_start';

  const recency = recencyDecay(input.post.createdAt, input.now);
  const engagement = engagementScore({
    likes: input.post.likes,
    comments: input.post.comments,
    shares: input.post.shares,
  });

  const postTokens = tokenizeText(input.post.text);
  const topicSim = cosineSimilarity(input.viewerTokens, postTokens);
  const authorBonus = input.viewerAuthorAffinity.has(input.post.authorId)
    ? 0.25
    : 0;
  const followBonus = input.viewerFollowedIds.has(input.post.authorId)
    ? 0.15
    : 0;
  const contentScore = Math.min(1, topicSim + authorBonus + followBonus);

  let cfSum = 0;
  let cfWeightTotal = 0;
  for (const w of input.neighborWeights.values()) {
    cfWeightTotal += w;
  }
  if (cfWeightTotal > 0) {
    for (const userId of input.post.engagedUserIds) {
      const w = input.neighborWeights.get(userId);
      if (w !== undefined) cfSum += w;
    }
  }
  const cfScore =
    cfWeightTotal > 0 ? Math.min(1, cfSum / Math.min(cfWeightTotal, 1.5)) : 0;

  const baseContentBlock =
    0.45 * contentScore + 0.3 * recency + 0.25 * engagement;
  const rawScore = alpha * cfScore + (1 - alpha) * baseContentBlock;
  const score = Number(rawScore.toFixed(6));

  let reason = 'Recent post';
  if (mode === 'hybrid' && cfScore >= 0.35) {
    reason = 'Popular with similar users';
  } else if (topicSim >= 0.2) {
    reason = 'Matched your interests';
  } else if (input.viewerFollowedIds.has(input.post.authorId)) {
    reason = 'From someone you follow';
  } else if (engagement >= 0.5) {
    reason = 'Trending now';
  }

  return { score, reason, mode };
}

/**
 * Scores a People You May Know candidate from 2-hop mutual follows,
 * co-liked posts, profile attribute overlap, and follower popularity.
 */
export function scoreUserCandidate(input: UserScoringInput): UserScoringResult {
  const { viewerProfile, candidate } = input;

  const mutualScore = Math.min(
    1,
    Math.log1p(Math.max(0, candidate.mutualCount)) / Math.log(11),
  );
  const coLikeScore = Math.min(
    1,
    Math.log1p(Math.max(0, candidate.coLikedPostsCount)) / Math.log(11),
  );

  let metaMatches = 0;
  if (normalizedEquals(viewerProfile.category, candidate.category))
    metaMatches += 1;
  if (normalizedEquals(viewerProfile.location, candidate.location))
    metaMatches += 1;
  if (normalizedEquals(viewerProfile.work, candidate.work)) metaMatches += 1;
  const metaScore = metaMatches / 3;

  const popularityScore = Math.min(
    1,
    Math.log1p(Math.max(0, candidate.followersCount)) / Math.log(101),
  );

  const base =
    0.45 * mutualScore +
    0.25 * coLikeScore +
    0.2 * metaScore +
    0.1 * popularityScore;
  const followsViewerBonus = candidate.followsViewer ? 0.25 : 0;
  const activityBonus =
    0.05 *
    Math.min(
      1,
      Math.log1p(Math.max(0, candidate.postsCount ?? 0)) / Math.log(11),
    );
  const rawScore = Math.min(1, base + followsViewerBonus + activityBonus);
  const score = Number(rawScore.toFixed(6));

  let reason = 'Suggested for you';
  if (candidate.mutualCount > 0) {
    reason =
      candidate.mutualCount === 1
        ? '1 mutual connection'
        : `${candidate.mutualCount} mutual connections`;
  } else if (candidate.followsViewer) {
    reason = 'Follows you';
  } else if (metaMatches > 0 || candidate.coLikedPostsCount > 0) {
    reason = 'Shared interests';
  } else if (candidate.followersCount >= 5) {
    reason = 'Popular creator';
  }

  return { score, mutualCount: Math.max(0, candidate.mutualCount), reason };
}
