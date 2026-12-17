# Research: Roadmap Phase 4 — Follow / Unfollow

**Feature**: `specs/004-user-follow` | **Date**: 2026-11-29 | **Plan**: [plan.md](./plan.md)

All Technical Context unknowns are resolved as Decision / Rationale / Alternatives.

---

## R1. Follow table shape and uniqueness

- **Decision**: Add `Follow` table with:
  - `followerId` (FK `User.id`, cascade on delete)
  - `followingId` (FK `User.id`, cascade on delete)
  - `createdAt` (`timestamptz`)
  - Unique composite key on `(followerId, followingId)`
  - Check rule at application/service layer: `followerId !== followingId`
- **Rationale**: Matches PRD FR-SOC-08 one-way follow with no duplicates.
- **Alternatives considered**:
  - Store follower ids array on `User`. Rejected: poor queryability and integrity.
  - Soft-delete follows. Rejected: unnecessary complexity for current requirements.

## R2. Idempotent follow/unfollow behavior

- **Decision**:
  - `POST /users/:id/follow` is idempotent:
    - creates relation if absent;
    - if already present, returns success with `isFollowing: true`.
  - `DELETE /users/:id/follow` is idempotent:
    - removes relation if present;
    - if already absent, still returns success with `isFollowing: false`.
- **Rationale**: Better mobile retry behavior and aligns with spec edge cases.
- **Alternatives considered**:
  - Return 409 on duplicate follow. Rejected: makes retries noisy and brittle.
  - Return 404 on unfollow non-existing relation. Rejected: not user-friendly for normal flow.

## R3. Self-follow rejection code

- **Decision**: Reject self-follow with `FORBIDDEN` (authenticated but not allowed).
- **Rationale**: Existing stable code catalog already includes `FORBIDDEN`; no new code needed.
- **Alternatives considered**:
  - `VALIDATION_FAILED`. Rejected: less explicit authorization intent.

## R4. Profile counters and viewer-relative follow state

- **Decision**: Extend profile read response with:
  - `followerCount`
  - `followingCount`
  - `isFollowedByMe`
- **Rationale**: Required by Phase 4 user stories without extra round-trip endpoints.
- **Alternatives considered**:
  - Separate `/users/:id/follow-summary` endpoint. Rejected: extra API call for every profile.

## R5. List endpoints and pagination contract

- **Decision**:
  - `GET /users/:id/followers?cursor=&limit=`
  - `GET /users/:id/following?cursor=&limit=`
  - Cursor pagination ordered by `createdAt DESC`, tie-break by related user id.
  - Server-enforced max page size (e.g. 50).
- **Rationale**: Constitution IX requires cursor pagination for user lists.
- **Alternatives considered**:
  - Offset pagination. Rejected: unstable under concurrent writes.
  - Return full list. Rejected: poor scalability and violates constraints.

## R6. Route placement decision

- **Decision**: Follow routes live under users namespace:
  - `POST /users/:id/follow`
  - `DELETE /users/:id/follow`
  - `GET /users/:id/followers`
  - `GET /users/:id/following`
- **Rationale**: Semantically tied to target user and consistent with PRD API sketch.
- **Alternatives considered**:
  - `/follows` root with body params. Rejected: less readable for profile-driven UI.

## R7. Authentication and authorization rules

- **Decision**:
  - All follow/list/profile-follow-state reads require bearer auth.
  - Any authenticated user may view others' follow graph (public social graph in current scope).
  - User existence checks return `NOT_FOUND`.
- **Rationale**: Follows Phase 4/Phase 3 visibility rules and current product scope.
- **Alternatives considered**:
  - Restrict follower list visibility. Rejected: not specified and would block social discovery.

## R8. Backend query strategy and indexes

- **Decision**:
  - Add indexes:
    - `@@unique([followerId, followingId])`
    - `@@index([followingId, createdAt])` for followers list
    - `@@index([followerId, createdAt])` for following list
  - Count via Prisma `count()` scoped by follower/following.
- **Rationale**: Supports list/counter performance targets and avoids N+1.
- **Alternatives considered**:
  - Compute counts in app memory from full lists. Rejected: inefficient and non-scalable.

## R9. Mobile screen flow for Phase 4

- **Decision**:
  - Add user profile by id route (read-only identity + follow actions).
  - Add followers and following list routes from that profile.
  - Keep own profile editing under existing `/profile` route from Phase 3.
- **Rationale**: Enables end-to-end follow demo without introducing Phase 9 search.
- **Alternatives considered**:
  - Reuse own profile screen for others via flags. Rejected: mixes edit and social concerns.

## R10. Offline behavior for follow actions

- **Decision**: Follow/unfollow is online-only in Phase 4; network failures surface as unreachable
  and do not queue.
- **Rationale**: Queue/outbox for social edges is not required by PRD phase order.
- **Alternatives considered**:
  - Offline queue for follows. Rejected: introduces sync complexity prematurely.

## R11. Contract output format

- **Decision**:
  - Single OpenAPI contract `contracts/follows.openapi.yaml` includes follow actions and lists,
    plus profile schema projection used by these responses.
  - Mobile UI contract in `contracts/mobile-follow-screens.md`.
- **Rationale**: Consistent with prior phases and traceable for `/speckit-tasks`.
- **Alternatives considered**:
  - Split into many OpenAPI files. Rejected: unnecessary overhead for this scope.

## R12. Dependency decision

- **Decision**: No new runtime dependencies for Phase 4.
- **Rationale**: Existing NestJS/Prisma/Expo stack already covers requirements.
- **Alternatives considered**:
  - Add pagination helper libraries. Rejected: trivial logic can stay local.

---

## Dependency justification (Constitution III)

No new dependencies are required in this phase.

---

## Explicitly not added in Phase 4

- Posts/feed visibility enforcement endpoints (Phase 5+)
- User search UI/API (Phase 9)
- Offline follow sync queues
- Follow approval or friend requests
- Any chat/call/deepfake functionality
