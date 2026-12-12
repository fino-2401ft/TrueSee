# Tasks: Close Social Gaps, Confirm Offline Chat, Real Push

**Input**: Design documents from `/specs/008-catchup-social-fcm/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Included for core logic per Constitution VII / plan (ownership, duration, idempotency/sync, comment ownership, push skip/register). Write failing tests before implementation in those stories.  
**Organization**: Phases follow owner delivery order (US1→US7).  
**UI**: English only; see `contracts/mobile-catchup-screens.md`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no incomplete dependency)
- **[Story]**: `US1`–`US7` for story phases only
- Every task includes exact file path(s)
- Constrained fields cite `data-model.md` `Entity.field`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Deps, error codes, domain stubs for catch-up work.

- [X] T001 Confirm feature branch/docs pointers in `specs/008-catchup-social-fcm/tasks.md` and `.specify/feature.json`
- [X] T002 [P] Add/confirm stable error codes (`VIDEO_DURATION_EXCEEDED`, `VIDEO_DURATION_MISSING`, `FORBIDDEN`, `VALIDATION_ERROR`) in `TrueSeeBE/src/common/error-codes.ts` (or project equivalent)
- [X] T003 [P] Add backend push sender dependency (`firebase-admin` and/or Expo Push HTTP client per `research.md`) in `TrueSeeBE/package.json`
- [X] T004 [P] Add `expo-notifications` (and any required Expo config plugins) in `TrueSeeFE/package.json` / `TrueSeeFE/app.config.ts` (or `app.json`)
- [X] T005 [P] Extend FE domain types for posts/sync/push in `TrueSeeFE/src/domain/post.ts`, `TrueSeeFE/src/domain/syncQueue.ts`, and `TrueSeeFE/src/domain/pushRegistration.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared Prisma schema, Nest stubs, FE API/SQLite stubs. **BLOCKS all user stories.**

- [X] T006 Extend Prisma `Post`, `PostMedia`, `PostComment`, and add `DevicePushToken` + `PushPlatform` in `TrueSeeBE/prisma/schema.prisma` (**cite** `data-model.md` `Post.clientPostId`, `Post.text`, `Post.visibility`, `PostMedia.durationSeconds`, `PostMedia.mediaType`, `PostComment.updatedAt`, `PostComment.content`, `DevicePushToken.token`, `DevicePushToken.platform`, `DevicePushToken.userId`)
- [X] T007 Generate Prisma migration in `TrueSeeBE/prisma/migrations/*_catchup_social_fcm/` for T006 fields (**cite** `data-model.md` fields from T006)
- [X] T008 [P] Extend Zod/DTO stubs for create/update post + comment mutate + upload purpose in `TrueSeeBE/src/posts/posts.schemas.ts`, `TrueSeeBE/src/posts/posts.dto.ts`, and `TrueSeeBE/src/uploads/uploads.schemas.ts` per `specs/008-catchup-social-fcm/contracts/posts-catchup.openapi.yaml`
- [X] T009 [P] Scaffold `TrueSeeBE/src/devices/` module (controller/service/repository/schemas stubs) and register in `TrueSeeBE/src/app.module.ts` per `specs/008-catchup-social-fcm/contracts/devices-push.openapi.yaml`
- [X] T010 [P] Add FE API stubs in `TrueSeeFE/src/infrastructure/postsApi.ts`, `TrueSeeFE/src/infrastructure/usersSearchApi.ts`, and `TrueSeeFE/src/infrastructure/devicesApi.ts`
- [X] T011 [P] Extend SQLite schema stubs for `local_post` / `local_post_media` and sync op types in `TrueSeeFE/src/infrastructure/sqliteMessengerStore.ts` (or rename-neutral shared store module) (**cite** `data-model.md` `local_post.clientPostId`, `local_post.userId`, `local_post.status`, `local_post_media.localUri`, `local_post_media.durationSeconds`, `sync_queue.opType`)
- [X] T012 [P] Add Expo routes stubs `TrueSeeFE/app/(app)/search.tsx` (user search) and ensure posts detail/compose entry points exist under `TrueSeeFE/app/(app)/posts.tsx` / `TrueSeeFE/app/(app)/posts/[id].tsx`

**Checkpoint**: Schema + stubs ready; story implementation can begin.

---

## Phase 3: User Story 1 - Edit and Delete My Posts (Priority: P1) 🎯 MVP

**Goal**: Author can PATCH text/visibility and DELETE own posts; non-authors refused; no media replace on edit.  
**Independent Test**: Author edit/delete works; non-author fails; media unchanged on edit (quickstart §1 / SC-001).

### Tests for User Story 1

> Write first; ensure FAIL before implementation.

- [X] T013 [P] [US1] Integration tests for post PATCH/DELETE ownership + visibility in `TrueSeeBE/test/posts-edit-delete.integration.spec.ts` (or `TrueSeeBE/src/posts/*.spec.ts` per repo convention)

### Implementation for User Story 1

- [X] T014 [US1] Implement update/delete in `TrueSeeBE/src/posts/posts.repository.ts` and `TrueSeeBE/src/posts/posts.service.ts` (**cite** `data-model.md` `Post.text`, `Post.visibility`; enforce no media mutation on update)
- [X] T015 [US1] Expose `PATCH /posts/:id` and `DELETE /posts/:id` in `TrueSeeBE/src/posts/posts.controller.ts` per `specs/008-catchup-social-fcm/contracts/posts-catchup.openapi.yaml`
- [X] T016 [US1] Add FE update/delete use-cases in `TrueSeeFE/src/application/posts.ts` and wire `TrueSeeFE/src/infrastructure/postsApi.ts`
- [X] T017 [US1] Add author Edit (text+visibility only) + Delete confirm UI in `TrueSeeFE/src/presentation/PostDetailScreen.tsx` (and/or `CreatePostDialog`-adjacent edit sheet) per `specs/008-catchup-social-fcm/contracts/mobile-catchup-screens.md`

**Checkpoint**: Online edit/delete posts demoable (MVP).

---

## Phase 4: User Story 2 - Publish Video Posts ≤ 30s (Priority: P1)

**Goal**: Create video posts; media-only text allowed; reject &gt;30s / missing duration client+server.  
**Independent Test**: ≤30s video publishes (empty text OK); &gt;30s rejected (SC-002).

### Tests for User Story 2

- [X] T018 [P] [US2] Integration tests for video duration + media-only create in `TrueSeeBE/test/posts-video.integration.spec.ts`

### Implementation for User Story 2

- [X] T019 [US2] Extend upload signature for post video in `TrueSeeBE/src/uploads/uploads.service.ts` and `TrueSeeBE/src/uploads/uploads.controller.ts` (`post_video` / `post_media` video resource per research)
- [X] T020 [US2] Enforce create validation: media-only `Post.text`, VIDEO `PostMedia.durationSeconds` ≤30 in `TrueSeeBE/src/posts/posts.schemas.ts` and `TrueSeeBE/src/posts/posts.service.ts` (**cite** `data-model.md` `Post.text`, `PostMedia.mediaType`, `PostMedia.durationSeconds`, `PostMedia.url`)
- [X] T021 [US2] Persist `durationSeconds` on create in `TrueSeeBE/src/posts/posts.repository.ts` (**cite** `data-model.md` `PostMedia.durationSeconds`)
- [X] T022 [US2] FE video pick + duration gate + optional empty text in `TrueSeeFE/src/application/posts.ts`, `TrueSeeFE/src/infrastructure/uploadsApi.ts`, and compose UI (`TrueSeeFE/src/presentation/CreatePostDialog.tsx` or equivalent)
- [X] T023 [US2] Ensure feed/detail playback for `VIDEO` in `TrueSeeFE/src/presentation/PostsScreen.tsx` and `TrueSeeFE/src/presentation/PostDetailScreen.tsx`

**Checkpoint**: Video posts + rejection work online.

---

## Phase 5: User Story 3 - Offline Post Create + Auto-Sync (Priority: P1)

**Goal**: Offline compose persists locally with `clientPostId`, auto-syncs, idempotent, account-isolated; same sync engine as messages.  
**Independent Test**: Airplane → create → force-close → relaunch → online auto-sync once; other account sees 0 pending (SC-003/004).

### Tests for User Story 3

- [X] T024 [P] [US3] Integration tests for idempotent `clientPostId` create in `TrueSeeBE/test/posts-idempotency.integration.spec.ts` (**cite** `data-model.md` `Post.clientPostId`)
- [X] T025 [P] [US3] Unit tests for post sync queue ordering/backoff classification in `TrueSeeFE/src/application/postsSync.test.ts` (or project test path)

### Implementation for User Story 3

- [X] T026 [US3] Require `clientPostId` on create + unique `(authorId, clientPostId)` upsert behavior in `TrueSeeBE/src/posts/posts.service.ts` and `TrueSeeBE/src/posts/posts.repository.ts` (**cite** `data-model.md` `Post.clientPostId`, `Post.authorId`)
- [X] T027 [US3] Implement `local_post` / `local_post_media` CRUD + sync_queue ops `POST_CREATE`/`POST_UPDATE`/`POST_DELETE` in `TrueSeeFE/src/infrastructure/sqliteMessengerStore.ts` (**cite** `data-model.md` `local_post.status`, `local_post.visibility`, `local_post.deletedLocally`, `local_post_media.localUri`, `sync_queue.opType`, `sync_queue.userId`)
- [X] T028 [US3] Implement shared flush for post ops (NetInfo/foreground/launch, concurrency ≤3) in `TrueSeeFE/src/application/postsSync.ts` and integrate with existing `TrueSeeFE/src/application/messengerSync.ts` (single engine family)
- [X] T029 [US3] Wire compose/feed to queue offline creates and show pending/failed/retry in `TrueSeeFE/src/application/posts.ts`, `TrueSeeFE/src/presentation/PostsScreen.tsx`, and `TrueSeeFE/src/presentation/CreatePostDialog.tsx`
- [X] T030 [US3] Queue offline PATCH/DELETE for server-backed posts and handle 404 conflicts in `TrueSeeFE/src/application/postsSync.ts` + `TrueSeeFE/src/application/posts.ts` (**cite** `data-model.md` `local_post.serverPostId`, `local_post.deletedLocally`)

**Checkpoint**: Offline post sync meets Phase 8 exit criteria.

---

## Phase 6: User Story 4 - Search Users (Priority: P2)

**Goal**: Debounced search by username/display name; profile fields only; cursor pagination.  
**Independent Test**: Partial query returns hits with four fields; empty query no dump (SC-005).

### Tests for User Story 4

- [X] T031 [P] [US4] Integration tests for `GET /users/search` in `TrueSeeBE/test/users-search.integration.spec.ts`

### Implementation for User Story 4

- [X] T032 [US4] Implement search query + cursor page in `TrueSeeBE/src/users/users.repository.ts` and `TrueSeeBE/src/users/users.service.ts` (no post bodies)
- [X] T033 [US4] Expose `GET /users/search` in `TrueSeeBE/src/users/users.controller.ts` per `specs/008-catchup-social-fcm/contracts/users-search.openapi.yaml`
- [X] T034 [US4] FE search use-case + debounce in `TrueSeeFE/src/application/userSearch.ts` and `TrueSeeFE/src/infrastructure/usersSearchApi.ts`
- [X] T035 [US4] Build search UI and wire `TrueSeeFE/app/(app)/search.tsx` + posts search affordance per `specs/008-catchup-social-fcm/contracts/mobile-catchup-screens.md`

**Checkpoint**: User search demoable.

---

## Phase 7: User Story 5 - Edit and Delete My Comments (Priority: P2)

**Goal**: Comment authors PATCH/DELETE own comments; others refused; visibility gated.  
**Independent Test**: Author edit/delete; non-author fails (SC-006).

### Tests for User Story 5

- [X] T036 [P] [US5] Integration tests for comment PATCH/DELETE ownership + visibility in `TrueSeeBE/test/comments-edit-delete.integration.spec.ts`

### Implementation for User Story 5

- [X] T037 [US5] Implement update/delete comment in `TrueSeeBE/src/posts/posts.repository.ts` and `TrueSeeBE/src/posts/posts.service.ts` (**cite** `data-model.md` `PostComment.content`, `PostComment.updatedAt`, `PostComment.userId`, `PostComment.postId`)
- [X] T038 [US5] Expose `PATCH /comments/:id` and `DELETE /comments/:id` in `TrueSeeBE/src/posts/posts.controller.ts` (or dedicated comments controller) per `specs/008-catchup-social-fcm/contracts/posts-catchup.openapi.yaml`
- [X] T039 [US5] FE comment edit/delete use-cases in `TrueSeeFE/src/application/posts.ts` (or `comments.ts`) + `TrueSeeFE/src/infrastructure/postsApi.ts`
- [X] T040 [US5] Add Edit/Delete actions on own comments in `TrueSeeFE/src/presentation/CommentsSheet.tsx` (or equivalent)

**Checkpoint**: Comment ownership complete.

---

## Phase 8: User Story 6 - Confirm Phase 11 Offline 1-1 Chat (Priority: P1)

**Goal**: Run Phase 11 exit script; remediate gaps; record confirmation (clears early-calls gate debt).  
**Independent Test**: All rows in `contracts/phase11-confirmation.md` PASS; report filed (SC-007).

### Implementation for User Story 6

- [X] T041 [US6] Execute confirmation checklist in `specs/008-catchup-social-fcm/contracts/phase11-confirmation.md` against current messenger offline path (`TrueSeeFE/src/application/messengerSync.ts`, `TrueSeeFE/src/infrastructure/sqliteMessengerStore.ts`)
- [X] T042 [US6] Remediate any FAIL items in messenger sync/store/API files under `TrueSeeFE/src/application/`, `TrueSeeFE/src/infrastructure/`, and/or `TrueSeeBE/src/messages/` as needed
- [X] T043 [US6] Re-run failed checklist rows and write `specs/008-catchup-social-fcm/phase11-confirmation-report.md`

**Checkpoint**: Phase 11 formally confirmed.

---

## Phase 9: User Story 7 - Real Device Push (Priority: P1)

**Goal**: Register/revoke tokens; real OS push for messages + like/comment; deep links; Android **and** iOS demo. No preference toggles.  
**Independent Test**: Background push on both OS; tap routes correctly; logout stops pushes (SC-008–010).

### Tests for User Story 7

- [X] T044 [P] [US7] Integration tests for push-token register/revoke in `TrueSeeBE/test/devices-push-tokens.integration.spec.ts` (**cite** `data-model.md` `DevicePushToken.token`, `DevicePushToken.platform`, `DevicePushToken.userId`)
- [X] T045 [P] [US7] Unit tests for push skip-self / skip-active-conversation / minimal payload rules in `TrueSeeBE/src/notifications/push.service.spec.ts` (or devices push service spec)

### Implementation for User Story 7

- [X] T046 [US7] Implement token upsert/revoke in `TrueSeeBE/src/devices/devices.repository.ts` and `TrueSeeBE/src/devices/devices.service.ts` (**cite** `data-model.md` `DevicePushToken.token`, `DevicePushToken.platform`, `DevicePushToken.userId`)
- [X] T047 [US7] Expose `POST /devices/push-tokens` and `DELETE /devices/push-tokens/:id` in `TrueSeeBE/src/devices/devices.controller.ts` per `specs/008-catchup-social-fcm/contracts/devices-push.openapi.yaml`
- [X] T048 [US7] Implement push sender + env wiring in `TrueSeeBE/src/notifications/push.service.ts` (or `TrueSeeBE/src/devices/push-sender.ts`); document vars in `TrueSeeBE/.env.example`
- [X] T049 [US7] Trigger message push (skip sender; skip if recipient viewing conversation) from `TrueSeeBE/src/messages/messages.service.ts`
- [X] T050 [US7] Trigger like/comment social push (skip actor) from `TrueSeeBE/src/posts/posts.service.ts` / notifications path; payload includes `postId` only (no full bodies)
- [X] T051 [US7] FE permission + token register/revoke on login/logout in `TrueSeeFE/src/application/pushRegistration.ts` and `TrueSeeFE/src/infrastructure/pushNotifications.ts`
- [X] T052 [US7] Handle notification response routing (message → conversation; social → post detail) in `TrueSeeFE/src/application/pushRouting.ts` and app root/layout under `TrueSeeFE/app/`
- [X] T053 [US7] Configure EAS/dev-client Android FCM + iOS APNs notification credentials for dual-OS demo (project config under `TrueSeeFE/`)

**Checkpoint**: Real push works on Android and iOS per quickstart §7.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Docs, OpenAPI sync, ARCHITECTURE, full quickstart pass.

- [X] T054 [P] Update `ARCHITECTURE.md` for post offline sync + DevicePushToken + FCM/Expo push
- [X] T055 [P] Ensure Nest OpenAPI/Swagger reflects new endpoints (posts PATCH/DELETE, comments, search, devices)
- [X] T056 [P] Sync `TrueSeeBE/.env.example` and `TrueSeeFE` env docs for push credentials
- [X] T057 Run full validation in `specs/008-catchup-social-fcm/quickstart.md` (including dual-OS push)
- [X] T058 Write feature completion notes in `specs/008-catchup-social-fcm/phase-completion-report.md` (files changed, tests, risks; stop for owner confirm)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → blocks all stories  
- **US1 → US2 → US3 → US4 → US5 → US6 → US7** preferred (owner order); US4/US5 can parallel after US3 if staffed  
- **US6** should run after messenger baseline is stable (after US3 sync engine changes preferred)  
- **US7** depends on Foundational devices scaffold; social push hooks need like/comment paths (already exist)  
- **Polish** after desired stories complete

### User Story Dependencies

| Story | Depends on | Notes |
| --- | --- | --- |
| US1 Edit/delete posts | Phase 2 | MVP |
| US2 Video posts | Phase 2; benefits from US1 compose patterns | Online video before offline media queue |
| US3 Offline post sync | Phase 2; US2 for video-offline path | Extends shared sync engine |
| US4 Search | Phase 2 | Independent of posts mutate |
| US5 Comment edit/delete | Phase 2 | Independent of search |
| US6 Phase 11 confirm | Prefer after US3 (shared SQLite/sync touched) | Confirm + remediate only |
| US7 Real push | Phase 2 devices; message/social events exist | Dual-OS acceptance |

### Parallel Opportunities

- T002–T005 (setup) in parallel  
- T008–T012 (foundational stubs) in parallel after T007  
- Per story: test tasks marked [P] in parallel before impl  
- US4 and US5 can proceed in parallel after Phase 2 (or after US3 if solo follows owner order)  
- T054–T056 polish docs in parallel  

### Parallel Example: User Story 1

```bash
# Tests first:
Task: T013 Integration tests posts-edit-delete

# Then sequential impl T014 → T015 → T016 → T017
```

### Parallel Example: User Story 7

```bash
Task: T044 devices-push-tokens integration tests
Task: T045 push skip-rules unit tests
# Then T046→T053
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Phase 1 Setup  
2. Phase 2 Foundational  
3. Phase 3 US1 edit/delete posts  
4. **STOP** — validate SC-001  

### Incremental Delivery (owner order)

1. US1 edit/delete → demo  
2. US2 video → demo  
3. US3 offline posts → demo  
4. US4 search → demo  
5. US5 comment mutate → demo  
6. US6 Phase 11 confirm → report  
7. US7 FCM both OS → demo  
8. Polish + quickstart + completion report → owner confirm  

### Suggested MVP scope

**User Story 1 only** (post edit/delete) after Setup + Foundational.

---

## Notes

- Single Sync Engine: extend messenger SQLite/`sync_queue`; do not add a second retry system  
- Post edit never replaces media (clarified)  
- Push defaults on; no preference toggles; social tap → post detail; both Android and iOS required  
- Commit after each task or logical group; Conventional Commits
