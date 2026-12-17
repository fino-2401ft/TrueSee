# Tasks: Share Post to Profile & In-App Notifications

**Input**: Design documents from `/specs/005-share-notifications/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: Demo-first execution — formal test suites deferred; validate via `quickstart.md` walkthrough.
**Organization**: Tasks grouped by user story for incremental delivery.
**UI note**: Notifications screen MUST match owner mockup (All/Unread, NEW/EARLIER, typed cards). Post-related notification taps open that post; FOLLOW taps open actor profile.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no direct dependency)
- **[Story]**: User story label (`US1`–`US5`)
- Every task includes exact file path(s)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Align codes and FE domain placeholders.

- [X] T001 Confirm feature ownership notes in `specs/005-share-notifications/tasks.md`
- [X] T002 [P] Add/confirm notification-related stable error usage in `TrueSeeBE/src/common/error-codes.ts`
- [X] T003 [P] Add FE domain types in `TrueSeeFE/src/domain/notification.ts` and API stub in `TrueSeeFE/src/infrastructure/notificationsApi.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema + Notifications module scaffold before stories.

**CRITICAL**: No story implementation starts until this phase is complete.

- [X] T004 Extend Prisma `PostShare` uniqueness and add `Notification` + `NotificationType` in `TrueSeeBE/prisma/schema.prisma` (**cite** `data-model.md` `PostShare.postId`, `PostShare.userId`, `Notification.recipientId`, `Notification.actorId`, `Notification.type`, `Notification.postId`, `Notification.commentId`, `Notification.previewText`, `Notification.readAt`, `Notification.createdAt`)
- [X] T005 Generate migration in `TrueSeeBE/prisma/migrations/*_share_notifications/` (**cite** `data-model.md` fields from T004)
- [X] T006 [P] Scaffold `TrueSeeBE/src/notifications/notifications.module.ts` and register in `TrueSeeBE/src/app.module.ts`
- [X] T007 [P] Add DTO/schemas matching `specs/005-share-notifications/contracts/shares-notifications.openapi.yaml` in `TrueSeeBE/src/notifications/notifications.dto.ts` and `TrueSeeBE/src/notifications/notifications.schemas.ts`
- [X] T008 [P] Add Expo route placeholder `TrueSeeFE/app/(app)/notifications.tsx`

**Checkpoint**: DB + module + route scaffold ready.

---

## Phase 3: User Story 1 - Share a Post Onto My Profile (Priority: P1) MVP

**Goal**: Idempotent share-to-profile; count +1 once per user–post.
**Independent Test**: Share once (count +1), share again (no bump); unauthorized share rejected.

### Implementation for User Story 1

- [X] T009 [US1] Implement idempotent share in `TrueSeeBE/src/posts/posts.repository.ts` and `TrueSeeBE/src/posts/posts.service.ts` (**cite** `data-model.md` `PostShare.postId`, `PostShare.userId`)
- [X] T010 [US1] Keep `POST /posts/:id/share` contract in `TrueSeeBE/src/posts/posts.controller.ts` returning 204 idempotently
- [X] T011 [US1] Add `GET /posts/:id` with visibility checks in `TrueSeeBE/src/posts/posts.controller.ts` / `posts.service.ts`
- [X] T012 [US1] Align FE share handling (no double-count on repeat) in `TrueSeeFE/src/application/posts.ts` and `TrueSeeFE/src/presentation/PostsScreen.tsx`

**Checkpoint**: Share idempotent end-to-end.

---

## Phase 4: User Story 2 - Browse Shared Posts on a Profile (Priority: P1)

**Goal**: Shared posts visible on sharer profile, labeled as shares.
**Independent Test**: After B shares A’s post, B’s profile shows the share; tap opens post when allowed.

### Implementation for User Story 2

- [X] T013 [US2] Implement `listSharesForUser` repository/service in `TrueSeeBE/src/posts/` or `TrueSeeBE/src/users/` (**cite** `data-model.md` `ProfileShareItem.available`, `ProfileShareItem.post`)
- [X] T014 [US2] Expose `GET /users/:id/shares` in `TrueSeeBE/src/users/users.controller.ts` per OpenAPI
- [X] T015 [US2] Add FE API + use-case in `TrueSeeFE/src/infrastructure/usersApi.ts` (or `postsApi.ts`) and application layer
- [X] T016 [US2] Render Shares section on `TrueSeeFE/src/presentation/ProfileScreen.tsx` and `TrueSeeFE/src/presentation/UserProfileScreen.tsx`

**Checkpoint**: Profile shares surface works.

---

## Phase 5: User Story 3 - In-App Notifications for Interactions (Priority: P1)

**Goal**: Create/list notifications; UI matches mockup; mark read / mark all.
**Independent Test**: Like/comment/share/follow by B creates A’s inbox items; All/Unread + NEW/EARLIER work.

### Implementation for User Story 3

- [X] T017 [US3] Implement notification create/list/mark-read repository in `TrueSeeBE/src/notifications/notifications.repository.ts` (**cite** `data-model.md` `Notification.type`, `Notification.readAt`, `Notification.previewText`)
- [X] T018 [US3] Implement `NotificationsService` create + inbox rules (no self-notify) in `TrueSeeBE/src/notifications/notifications.service.ts`
- [X] T019 [US3] Implement `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` in `TrueSeeBE/src/notifications/notifications.controller.ts`
- [X] T020 [US3] Hook like/comment/share success paths in `TrueSeeBE/src/posts/posts.service.ts` to create notifications
- [X] T021 [US3] Hook follow success in `TrueSeeBE/src/follows/follows.service.ts` to create FOLLOW notification
- [X] T022 [US3] Implement FE `notificationsApi` + use-cases in `TrueSeeFE/src/infrastructure/notificationsApi.ts` and `TrueSeeFE/src/application/notifications.ts`
- [X] T023 [US3] Build mockup-faithful `NotificationsScreen` in `TrueSeeFE/src/presentation/NotificationsScreen.tsx` (filters, NEW/EARLIER, badges, unread dots, mark all read)
- [X] T024 [US3] Wire route `TrueSeeFE/app/(app)/notifications.tsx` and deps in `TrueSeeFE/src/presentation/deps.tsx` / `TrueSeeFE/app/_layout.tsx`

**Checkpoint**: Inbox UI + create paths runnable.

---

## Phase 6: User Story 4 - Open Notification to the Right Place (Priority: P2)

**Goal**: Tap post notifications → that post; FOLLOW → actor profile; mark read on open.
**Independent Test**: Each type navigates correctly; unread clears on open.

### Implementation for User Story 4

- [X] T025 [US4] Add post detail route/screen `TrueSeeFE/app/(app)/posts/[id].tsx` + presentation using `GET /posts/:id`
- [X] T026 [US4] On notification tap in `TrueSeeFE/src/presentation/NotificationsScreen.tsx`: mark read then `router.push` to `/posts/[id]` (LIKE/COMMENT/SHARE) or `/users/[actorId]` (FOLLOW)

**Checkpoint**: Deep links from notifications work.

---

## Phase 7: User Story 5 - Reach Notifications from Bottom Nav (Priority: P2)

**Goal**: BottomNav Notifications opens the real screen.
**Independent Test**: Bell icon opens Notifications; Home/Profile still work.

### Implementation for User Story 5

- [X] T027 [US5] Point Notifications item to `/notifications` in `TrueSeeFE/src/presentation/BottomNav.tsx`
- [X] T028 [US5] Set `active="notifications"` when rendering BottomNav from Notifications screen

**Checkpoint**: Primary nav complete.

---

## Phase 8: Polish & Cross-Cutting

- [X] T029 [P] Seed sample notifications/shares in `TrueSeeBE/prisma/seed.ts` for demo if helpful
- [X] T030 Run typecheck/lint on `TrueSeeBE` and `TrueSeeFE`
- [X] T031 Validate against `specs/005-share-notifications/quickstart.md` walkthrough

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 → US4 → US5 → Polish
- US3 depends on Posts/Follows hooks after US1 share path exists
- US4 depends on US3 screen + GET post
- US5 depends on US3 route

### MVP

Complete through Phase 5 (US1–US3) for share + inbox UI; then US4–US5 for navigation polish.

### Parallel opportunities

- T002/T003; T006/T007/T008 after T005
- FE screen work can proceed against stubs once OpenAPI shapes exist
