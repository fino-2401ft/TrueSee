# Feature Specification: Adaptive Hybrid Filtering Recommendations

**Feature Branch**: `main` (retrospective SDD spec documenting implemented feature `5af91b7`, hardened in `6576a64`, seeded in `5182c00`)

**Created**: 2026-12-20

**Status**: Implemented & Verified (CI Run `#50631404735` on `f8d75f2`)

**Input**: Extend TrueSee's chronological Newsfeed and empty Search view with real-time, privacy-preserving personalized post ranking (`For You`) and 2-hop social discovery (`People You May Know`) without adding offline model training or Prisma schema migrations.

**Out of scope for this feature**: Offline ML training pipelines (`train.py` / embeddings store), schema changes to `prisma/schema.prisma`, cross-user leakage of private/followers-only posts, and fabricated/placeholder recommendation reasons.

## Core Scoring Rules (Exact Contract)

### Post Hybrid Ranking (`GET /api/v1/recommendations/feed`)

- **Candidate Pool**: Up to `200` newest permitted posts fetched via SQL where `authorId = viewerId`, `visibility = PUBLIC`, or `visibility = FOLLOWERS` from authors followed by `viewerId`.
- **Viewer Signals**: Followed user IDs, unique liked/commented/shared posts (up to 100 recent per type), 50 recent authored posts, and profile metadata (`category`, `work`).
- **Components**:
  - `contentScore = min(1, cosineSimilarity(viewerTokens, postTokens) + authorAffinityBonus(0.25) + followBonus(0.15))`
  - `recency = 2^(-ageHours / 48)` (`48h` half-life)
  - `engagement = min(1, log1p(likes + 2 * comments + 3 * shares) / log(51))`
  - `base = 0.45 * contentScore + 0.30 * recency + 0.25 * engagement`
  - **Neighbor Similarity (Collaborative Filtering)**: `0.6 * Jaccard(likedPosts) + 0.4 * Jaccard(followedUsers)` over users who engaged with candidate posts.
- **Adaptive Weighting**:
  - `alpha = min(0.65, max(0, interactionCount) / 20)`
  - `mode = alpha > 0 ? 'hybrid' : 'cold_start'`
  - `finalScore = round6(alpha * cfScore + (1 - alpha) * base)`
- **Explanation Labels**: `Popular with similar users` (hybrid, `cfScore >= 0.35`), `Matched your interests` (`topicSim >= 0.2`), `From someone you follow`, `Trending now` (`engagement >= 0.5`), or `Recent post`.

### User Discovery (`GET /api/v1/recommendations/users`)

- Excludes self and already-followed users, ranking candidates by:
  - `mutualScore = min(1, log1p(mutualCount) / log(11))` — weight **`0.45`**
  - `coLikeScore = min(1, log1p(coLikedPostsCount) / log(11))` — weight **`0.25`**
  - `metaScore = matchedFields / 3` across `category`, `location`, `work` (case-insensitive trimmed equality) — weight **`0.20`**
  - `popularityScore = min(1, log1p(followersCount) / log(101))` — weight **`0.10`**
  - `finalScore = round6(0.45 * mutualScore + 0.25 * coLikeScore + 0.20 * metaScore + 0.10 * popularityScore)`
- **Explanation Labels**: `1 mutual connection` / `<N> mutual connections`, `Shared interests`, `Popular creator` (`followersCount >= 5`), or `Suggested for you`.

## User Scenarios & Testing

### User Story 1 - Browse Personalized `For You` Feed (Priority: P1)

A signed-in member switches the Newsfeed tab from `Latest` to `For You` and receives posts ranked by adaptive hybrid score, each annotated with a human-readable explanation chip.

**Independent Test**: Seed clustered users/posts (`npm run prisma:seed:demo`), sign in as `dev_fan@truesee.demo`, open `For You`, confirm AI/Mobile posts rank above unrelated clusters with reason labels and valid pagination.

**Acceptance Scenarios**:

1. **Given** a signed-in user with `>= 1` unique interaction signal, **When** `GET /api/v1/recommendations/feed` is called, **Then** the response returns `mode: 'hybrid'`, posts ordered by descending hybrid score, and reason chips matching the dominant signal.
2. **Given** a post with more than `50` likes that the viewer has liked, **When** `For You` renders that post, **Then** `isLikedByMe` is accurately `true` (checked directly by `viewerId` in SQL rather than scanning a 50-row sample).
3. **Given** a user rapidly switches between `Latest` and `For You` or scrolls quickly at the bottom, **When** an older request resolves late or a duplicate pagination trigger fires, **Then** stale responses are discarded (`requestSeqRef`) and duplicate offset requests are suppressed (`loadingMoreRef`).

### User Story 2 - Discover `People You May Know` (Priority: P1)

A signed-in member opens the Search screen with an empty query and sees up to `10` ranked user suggestions with 1-tap `Follow` / `Following` actions and clear reason labels.

**Independent Test**: Sign in as `maya@truesee.demo` or `dev_fan@truesee.demo`, open Search with empty input, verify suggested users exclude self and already-followed accounts, and tap `Follow`.

**Acceptance Scenarios**:

1. **Given** a signed-in user with follows and likes, **When** the Search query is empty, **Then** `GET /api/v1/recommendations/users` returns candidates prioritizing 2-hop mutual connections, co-liked posts, and matching `category`/`location`/`work`.
2. **Given** the user taps `Follow` on a suggestion, **When** the request succeeds, **Then** the UI toggles state immediately without clearing unrelated results.

### User Story 3 - Privacy & Cold-Start Invariants (Priority: P1)

Every recommendation query enforces strict visibility rules in SQL before scoring, and brand-new accounts with zero history receive sensible non-empty recommendations without errors.

**Acceptance Scenarios**:

1. **Given** another user owns a `FOLLOWERS` or private post that the viewer does not have access to, **When** `GET /api/v1/recommendations/feed` runs, **Then** that post never enters the scoring candidate pool and never leaks into the response.
2. **Given** a newly created account (`newbie@truesee.demo`, `0` signals), **When** `For You` is requested, **Then** `alpha = 0`, `mode = 'cold_start'`, and the feed falls back cleanly to recency, engagement, and public content.
3. **Given** an unauthenticated request to either endpoint, **When** called without a valid session token, **Then** the backend returns `HTTP 401`.

### User Story 4 - Offline Graceful Fallback (Priority: P1)

When the device loses connectivity while opening or refreshing `For You`, the mobile app never crashes or wipes already-loaded items.

**Acceptance Scenarios**:

1. **Given** the device is offline, **When** the user switches to `For You` or pulls to refresh, **Then** the app falls back to the cached/latest feed and preserves the visible notice `Showing latest feed while offline.` without overwriting it on the automatic refresh cycle (`skipNextRefreshRef`).

## Edge Cases & Hardening

- **>50 likes `isLikedByMe` lookup (`6576a64`)**: Repository queries the viewer's like specifically instead of searching a capped 50-like preview list, preventing false `isLikedByMe = false` states that trigger duplicate-like errors.
- **Tab race & pagination deduplication (`6576a64`)**: Sequence guard drops stale tab responses; ref lock prevents parallel `offset` fetches while loading more.
- **Offline notice preservation (`6576a64`)**: One-shot ref prevents automatic tab-switch refresh from overwriting the offline fallback banner.
- **Zero-data clustering (`5182c00`)**: Idempotent script `TrueSeeBE/prisma/seed-recommendations.ts` seeds `26` realistic profiles across `4` topic clusters, `48` posts (`42 PUBLIC`, `6 FOLLOWERS`), threaded comments, shares, and 2-hop follows with zero artificial engagement boosts.

## Verification References

- Backend unit tests: `TrueSeeBE/test/unit/recommendations/hybrid-scoring.spec.ts`, `TrueSeeBE/test/unit/recommendations/recommendations.repository.spec.ts`
- Backend PG 18 integration tests: `TrueSeeBE/test/integration/recommendations.spec.ts`
- Mobile application tests: `TrueSeeFE/__tests__/application/recommendations.test.ts`
- Independent CI verification: GitHub Actions `CI` run `#50631404735` on `f8d75f2`
