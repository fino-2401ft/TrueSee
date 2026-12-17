# Implementation Plan: Roadmap Phase 4 — Follow / Unfollow

**Branch**: `004-user-follow` (work lands on `main`, same as Phases 1-3) | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-user-follow/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Implement one-way, immediate follow relationships with idempotent behavior, profile-level follow
state/counters, and paginated follower/following lists.

**Backend**:
- Add `FollowsModule` with authenticated routes:
  - `POST /users/:id/follow`
  - `DELETE /users/:id/follow`
  - `GET /users/:id/followers`
  - `GET /users/:id/following`
- Add `Follow` table with unique `(followerId, followingId)` and self-follow rejection.
- Extend profile read to expose `followerCount`, `followingCount`, and `isFollowedByMe`.

**Mobile**:
- Add ability to open another user profile by id.
- Add Follow/Unfollow control with optimistic-safe refresh.
- Add Followers/Following list screens with cursor pagination and empty/error states.
- Keep Phase 3 profile-completion gate behavior unchanged.

Decisions and alternatives: [research.md](./research.md).

## Technical Context

<!--
  ACTION REQUIRED: Replace the content in this section with the technical details
  for the project. The structure here is presented in advisory capacity to guide
  the iteration process.
-->

**Language/Version**: TypeScript 6.0.3 (`strict`) on Node.js 22 LTS.

**Primary Dependencies**:
- Existing backend: NestJS 12.6, Prisma 7.10.1, Zod 4, nestjs-pino.
- Existing mobile: Expo SDK 58 / React Native 0.88, Expo Router, Zustand.
- New runtime dependencies: none expected for Phase 4.

**Storage**:
- PostgreSQL 18 via Prisma: new `Follow` table + indexes/migration.
- No new cloud storage and no new local persistence tables in this phase.

**Testing**:
- Backend: Jest unit + integration tests for follow/unfollow/list/profile counters.
- Mobile: RNTL for follow button state, profile counter rendering, list pagination states.
- Manual device checks for end-to-end UX with two accounts.

**Target Platform**: Backend Node service; Android dev-client acceptance (iOS optional for this phase).

**Project Type**: Mobile app + API (existing two-project layout).

**Performance Goals**:
- Follow/unfollow writes complete under 300 ms p95 on local demo data.
- Followers/following list endpoints under 500 ms p95 for one page on seeded demo data.
- Profile follow state/counter payload remains lightweight and renders without extra round-trips.

**Constraints**:
- Exactly Phase 4 scope only (no posts/feed/search/chat/calls/deepfake work).
- Authentication required on all follow routes; stable machine-readable error codes.
- Follow is one-way and instant; no pending approvals.
- Idempotent duplicate follow/unfollow behavior required.
- Cursor pagination required for list endpoints (Constitution IX).
- No offline queue for social edges in this phase.

**Scale/Scope**:
- One new backend module (`FollowsModule`) + related profile projection updates.
- One new DB table and migration.
- 3-4 new mobile screens/routes for user profile by id and follower/following lists.
- Four follow endpoints plus profile response extension.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution version: **1.0.1**.

| Principle | Pre-research | Post-design | Evidence |
| --- | --- | --- | --- |
| I. Phase-Gated, Spec-Driven Delivery | PASS | PASS | Spec explicitly scoped to Phase 4; posts/feed/search deferred to later phases. |
| II. Modular Architecture & Clean Layering | PASS | PASS | New `FollowsModule`; controllers remain thin; mobile logic in application/infrastructure layers. |
| III. Approved Stack & Dependency Discipline | PASS | PASS | No stack changes required; existing approved stack only. |
| IV. Offline-First Data Integrity | PASS | PASS | Phase 4 online-only follow edges documented; no queue semantics altered. |
| V. Security by Default | PASS | PASS | Auth required for all follow/list/profile-follow-state reads; stable error codes. |
| VI. Privacy & Responsible Deepfake | PASS | PASS | No account-level privacy field added; no deepfake work introduced. |
| VII. Test-First for Core Logic | PASS | PASS | Follow uniqueness/idempotency and auth/authorization paths covered by tests first. |
| VIII. Code Quality & Maintainability | PASS | PASS | TS strict, lint/format, no cross-layer leakage. |
| IX. Performance, Scalability & Reliability | PASS | PASS | Cursor pagination and indexed follow queries included in data model/contracts. |
| X. Documentation & Traceability | PASS | PASS | Plan/research/data-model/contracts/quickstart generated for this phase. |
| XI. AI Coding Agent Conduct | PASS | PASS | No irreversible decisions beyond approved phase scope. |

**Gate result**: PASS.

## Project Structure

### Documentation (this feature)

```text
specs/004-user-follow/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── follows.openapi.yaml
│   └── mobile-follow-screens.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks (not by this command)
```

### Source Code (repository root)
New (`+`) and changed (`~`) paths only:

```text
TrueSee/
├── TrueSeeBE/
│   ├── prisma/
│   │   ├── ~ schema.prisma
│   │   └── + migrations/<ts>_follows_phase4/
│   ├── src/
│   │   ├── ~ app.module.ts
│   │   ├── ~ common/error-codes.ts
│   │   ├── ~ users/                         # profile projection adds follow counters/state
│   │   └── + follows/
│   │       ├── follows.module.ts
│   │       ├── follows.controller.ts
│   │       ├── follows.service.ts
│   │       ├── follows.repository.ts
│   │       ├── follows.schemas.ts
│   │       └── follow-pagination.ts
│   └── test/
│       ├── unit/follows/...
│       └── integration/
│           ├── + follows-post.spec.ts
│           ├── + follows-delete.spec.ts
│           ├── + follows-lists.spec.ts
│           └── ~ users-get.spec.ts
│
└── TrueSeeFE/
    ├── app/
    │   ├── ~ (app)/home.tsx                  # entry to open user profile by id
    │   ├── + (app)/users/[id].tsx
    │   ├── + (app)/users/[id]/followers.tsx
    │   └── + (app)/users/[id]/following.tsx
    ├── src/
    │   ├── application/+ followUser.ts, unfollowUser.ts, listFollowers.ts, listFollowing.ts
    │   ├── infrastructure/+ followsApi.ts
    │   └── presentation/+ UserProfileScreen, FollowListScreen
    └── __tests__/ + follow profile/list behavior tests
```

**Structure Decision**: Keep existing mobile + API structure. Backend gets a dedicated
`FollowsModule`; mobile extends profile/navigation surfaces without introducing new global state
management libraries.

## Complexity Tracking

No constitution violations expected at plan time.
