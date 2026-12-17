# Tasks: Roadmap Phase 4 — Follow / Unfollow

**Input**: Design documents from `/specs/004-user-follow/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: Skipped by user request for demo-first execution (`/speckit-tasks prioritize runnable demo first, skip test`).
**Organization**: Tasks are grouped by user story and ordered for fastest runnable device demo.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no direct dependency)
- **[Story]**: User story label (`US1`, `US2`, `US3`, `US4`)
- Every task includes exact file path(s)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Minimal setup for a runnable follow demo.

- [X] T001 Align Phase 4 execution notes and task ownership in `specs/004-user-follow/tasks.md`
- [X] T002 [P] Add/confirm follow-related stable error codes in `TrueSeeBE/src/common/error-codes.ts`
- [X] T003 [P] Add/confirm follow domain and API type placeholders in `TrueSeeFE/src/domain/follow.ts` and `TrueSeeFE/src/infrastructure/followsApi.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core schema/module/router prerequisites for all stories.

**CRITICAL**: No story implementation starts until this phase is complete.

- [X] T004 Create Prisma `Follow` model + constraints in `TrueSeeBE/prisma/schema.prisma` (**cite** `data-model.md` `Follow.followerId`, `Follow.followingId`, `Follow.createdAt`)
- [X] T005 Generate and commit migration in `TrueSeeBE/prisma/migrations/*_follows_phase4/` (**cite** `data-model.md` `Follow.followerId`, `Follow.followingId`, `Follow.createdAt`)
- [X] T006 [P] Register and scaffold follows module in `TrueSeeBE/src/app.module.ts` and `TrueSeeBE/src/follows/follows.module.ts`
- [X] T007 [P] Implement shared follow request/response schemas in `TrueSeeBE/src/follows/follows.schemas.ts` matching `specs/004-user-follow/contracts/follows.openapi.yaml`
- [X] T008 [P] Add route placeholders for `TrueSeeFE/app/(app)/users/[id].tsx`, `TrueSeeFE/app/(app)/users/[id]/followers.tsx`, and `TrueSeeFE/app/(app)/users/[id]/following.tsx`

**Checkpoint**: DB + module + route scaffold ready for demo stories.

---

## Phase 3: User Story 1 - Follow and Unfollow Another User (Priority: P1) MVP

**Goal**: Follow/unfollow works immediately with idempotency and self-follow rejection.
**Independent Test**: A follows B, repeats follow (no duplicate), unfollows B, self-follow is blocked.

### Implementation for User Story 1

- [X] T009 [US1] Implement follow edge create/delete/find operations in `TrueSeeBE/src/follows/follows.repository.ts` (**cite** `data-model.md` `Follow.followerId`, `Follow.followingId`)
- [X] T010 [US1] Implement idempotent follow/unfollow service logic and self-follow guard in `TrueSeeBE/src/follows/follows.service.ts` (**cite** `data-model.md` `Follow.followerId`, `Follow.followingId`)
- [X] T011 [US1] Implement `POST /users/:id/follow` and `DELETE /users/:id/follow` in `TrueSeeBE/src/follows/follows.controller.ts`
- [X] T012 [US1] Implement FE follow/unfollow API calls in `TrueSeeFE/src/infrastructure/followsApi.ts`
- [X] T013 [US1] Implement FE follow/unfollow use-cases in `TrueSeeFE/src/application/followUser.ts` and `TrueSeeFE/src/application/unfollowUser.ts`
- [X] T014 [US1] Implement follow CTA pending/success/error behavior in `TrueSeeFE/src/presentation/UserProfileScreen.tsx`

**Checkpoint**: Core follow/unfollow flow is runnable.

---

## Phase 4: User Story 4 - Open Another User Profile by ID (Priority: P2) Demo Path

**Goal**: User can reach another profile by id and run follow actions on device.
**Independent Test**: Open known target id from app shell; own-id route hides follow CTA; missing id shows not-found.

### Implementation for User Story 4

- [X] T015 [US4] Implement user-profile-by-id route screen in `TrueSeeFE/app/(app)/users/[id].tsx`
- [X] T016 [US4] Add demo entry navigation to open profile-by-id in `TrueSeeFE/src/presentation/HomeScreen.tsx` and `TrueSeeFE/app/(app)/home.tsx`
- [X] T017 [US4] Implement profile-by-id loading/not-found/own-id-no-follow behavior in `TrueSeeFE/src/presentation/UserProfileScreen.tsx`
- [X] T018 [US4] Add profile-by-id orchestration in `TrueSeeFE/src/application/loadUserProfileById.ts`

**Checkpoint**: Device demo path is complete (open profile by id + follow/unfollow).

---

## Phase 5: User Story 2 - Show Follower/Following Counts on Profiles (Priority: P1)

**Goal**: Profile response includes `followerCount`, `followingCount`, `isFollowedByMe`.
**Independent Test**: After follow/unfollow, counts and follow state update consistently on profile reads.

### Implementation for User Story 2

- [X] T019 [US2] Build follow summary mapper in `TrueSeeBE/src/follows/follow-summary.ts` (**cite** `data-model.md` `PublicProfileWithFollow.followerCount`, `PublicProfileWithFollow.followingCount`, `PublicProfileWithFollow.isFollowedByMe`)
- [X] T020 [US2] Extend users service profile read in `TrueSeeBE/src/users/users.service.ts` and `TrueSeeBE/src/users/users.dto.ts` to include follow summary
- [X] T021 [US2] Align `GET /users/:id` controller/OpenAPI response in `TrueSeeBE/src/users/users.controller.ts` with `specs/004-user-follow/contracts/follows.openapi.yaml`
- [X] T022 [US2] Extend FE users profile parsing in `TrueSeeFE/src/infrastructure/usersApi.ts` and `TrueSeeFE/src/domain/follow.ts`
- [X] T023 [US2] Render follower/following counts + follow state in `TrueSeeFE/src/presentation/UserProfileScreen.tsx`

**Checkpoint**: Profile follow summary works end-to-end.

---

## Phase 6: User Story 3 - Browse Paginated Followers/Following Lists (Priority: P2)

**Goal**: Followers/following lists load with cursor pagination.
**Independent Test**: Load first and next pages without duplicate ids; empty list shows clean empty state.

### Implementation for User Story 3

- [X] T024 [US3] Implement cursor helper in `TrueSeeBE/src/follows/follow-pagination.ts` (**cite** `data-model.md` `Follow.createdAt`)
- [X] T025 [US3] Implement followers/following list queries in `TrueSeeBE/src/follows/follows.repository.ts` (**cite** `data-model.md` `Follow.followingId`, `Follow.followerId`, `Follow.createdAt`)
- [X] T026 [US3] Implement list service use-cases returning `FollowListPage` in `TrueSeeBE/src/follows/follows.service.ts` (**cite** `data-model.md` `FollowListPage.nextCursor`)
- [X] T027 [US3] Implement `GET /users/:id/followers` and `GET /users/:id/following` in `TrueSeeBE/src/follows/follows.controller.ts`
- [X] T028 [US3] Implement FE list calls and use-cases in `TrueSeeFE/src/infrastructure/followsApi.ts`, `TrueSeeFE/src/application/listFollowers.ts`, and `TrueSeeFE/src/application/listFollowing.ts`
- [X] T029 [US3] Implement shared list UI in `TrueSeeFE/src/presentation/FollowListScreen.tsx`
- [X] T030 [US3] Wire list routes in `TrueSeeFE/app/(app)/users/[id]/followers.tsx` and `TrueSeeFE/app/(app)/users/[id]/following.tsx`

**Checkpoint**: Followers/following pagination is runnable.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Finalize docs and run demo validations (without adding new tests).

- [X] T031 [P] Confirm Swagger decorators/response schemas align with `specs/004-user-follow/contracts/follows.openapi.yaml` in `TrueSeeBE/src/follows/follows.controller.ts` and `TrueSeeBE/src/users/users.controller.ts`
- [ ] T032 [P] Update `ARCHITECTURE.md` with follows module and mobile follow routes
- [ ] T033 [P] Update `README.md` with two-account follow demo run steps
- [ ] T034 Execute manual validation checklist in `specs/004-user-follow/quickstart.md` sections B-C and record results in `specs/004-user-follow/phase-completion-report.md`
- [X] T035 Run lint/typecheck only (`TrueSeeBE` + `TrueSeeFE`) and fix Phase 4 issues (`npm run lint`, `npm run typecheck`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: starts immediately.
- **Phase 2 (Foundational)**: depends on Phase 1 and blocks all story work.
- **Phase 3 (US1)**: depends on Phase 2.
- **Phase 4 (US4 demo path)**: depends on US1 follow APIs and FE use-cases.
- **Phase 5 (US2)**: depends on US1 relation graph and users profile response path.
- **Phase 6 (US3)**: depends on Phase 2 and follow repository/service.
- **Phase 7 (Polish)**: depends on selected stories complete.

### User Story Dependencies

- **US1** is MVP core.
- **US4** is sequenced immediately after US1 for runnable device demo.
- **US2** adds profile summary depth.
- **US3** adds list pagination breadth.

---

## Parallel Opportunities

- Foundational: T006, T007, T008.
- US1 parallelizable: T009 and T012 can start in parallel after schema/module readiness.
- Polish docs: T031, T032, T033.

---

## Parallel Example: Demo-First Track

```bash
# After foundational tasks:
T009 follows repository (backend)
T012 followsApi client (frontend)

# Then converge:
T010/T011 backend service+controller
T013/T014 FE use-case+UI
T015-T018 profile-by-id route demo
```

---

## Implementation Strategy

### Runnable Demo First

1. Complete Phase 1 + Phase 2.
2. Complete US1 (Phase 3).
3. Complete US4 (Phase 4).
4. Demo follow flow on device with two accounts.

### Incremental Completion

1. Add US2 profile counters/state.
2. Add US3 paginated lists.
3. Finish docs + validation + lint/typecheck.

---

## Notes

- No test creation tasks are included per user request.
- Constrained field citations included in implementation tasks:
  - `Follow.followerId`, `Follow.followingId`, `Follow.createdAt`
  - `PublicProfileWithFollow.followerCount`, `PublicProfileWithFollow.followingCount`, `PublicProfileWithFollow.isFollowedByMe`
- Avoid Phase 5+ scope (posts/feed/search/chat/calls/deepfake).
