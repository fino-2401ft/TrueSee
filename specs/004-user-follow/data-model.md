# Data Model: Roadmap Phase 4 — Follow / Unfollow

**Feature**: `specs/004-user-follow` | **Date**: 2026-11-29 | **Research**: [research.md](./research.md)

Phase 4 adds the social follow graph and exposes follow-aware profile projections.

## Server (PostgreSQL via Prisma)

### `Follow` (new)

| Field | Type | Rules |
| --- | --- | --- |
| `followerId` | uuid, FK -> `User.id` | User who follows another user |
| `followingId` | uuid, FK -> `User.id` | User being followed |
| `createdAt` | timestamptz | Relationship creation timestamp |

**Primary integrity rules**:

- Unique pair: `(followerId, followingId)` appears at most once.
- Self-follow forbidden: `followerId` MUST differ from `followingId` (validated in service).

**Indexes**:

- `@@unique([followerId, followingId])`
- `@@index([followingId, createdAt])` for followers list reads
- `@@index([followerId, createdAt])` for following list reads

### `User` (unchanged columns; extended projection)

Phase 4 does not add/remove `User` columns. Profile response shape is extended with derived
follow graph values:

| Derived field | Type | Description |
| --- | --- | --- |
| `followerCount` | number | Count of `Follow` rows where `followingId = user.id` |
| `followingCount` | number | Count of `Follow` rows where `followerId = user.id` |
| `isFollowedByMe` | boolean | Whether viewer follows target (`viewerId -> targetId`) |

## Derived read models

### `PublicProfileWithFollow`

```text
{
  id: UUID
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  bio: string | null
  createdAt: ISODateTime
  followerCount: number
  followingCount: number
  isFollowedByMe: boolean
}
```

Used by:

- `GET /users/:id` (Phase 4 projection)
- Follow/unfollow action responses (target profile snapshot)

### `FollowListItem`

```text
{
  id: UUID
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  bio: string | null
  createdAt: ISODateTime
  isFollowedByMe: boolean
}
```

### `FollowListPage`

```text
{
  items: FollowListItem[]
  nextCursor: string | null
}
```

Cursor is opaque to clients and encodes sort position (`createdAt`, user id tie-breaker).

## State transitions

### Follow relationship (for a given pair A -> B)

```text
not_following --POST follow--> following
following     --DELETE follow--> not_following
following     --POST follow--> following      (idempotent)
not_following --DELETE follow--> not_following (idempotent)
```

### Invalid transitions

- `A -> A` follow request: rejected (`FORBIDDEN`), no state change.
- Target user missing: rejected (`NOT_FOUND`), no state change.

## Validation summary

| Concern | Rule |
| --- | --- |
| Authentication | All follow/list/profile-follow-state reads require valid bearer token |
| Uniqueness | One row per `(followerId, followingId)` pair |
| Self-follow | Not allowed |
| Pagination | Cursor-based; server max limit enforced |
| Scope boundary | No post/feed/search/chat/call/deepfake model changes in this phase |
