# Tasks: Messenger (Direct + Group Chat)

**Input**: Design documents from `/specs/006-messenger-group-chat/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: Demo-first — formal TDD suites not required by spec; validate via `quickstart.md`. Add focused BE integration coverage in Polish for core rules (idempotency, follow-gate, group min, video duration).
**Organization**: Tasks grouped by user story for incremental delivery.
**UI note**: List + thread MUST match owner mockups (search, cards, bubbles, composer). Call/video icons are placeholders only.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no direct dependency)
- **[Story]**: User story label (`US1`–`US6`)
- Every task includes exact file path(s)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, error codes, FE domain stubs.

- [X] T001 Confirm feature ownership notes in `specs/006-messenger-group-chat/tasks.md`
- [X] T002 [P] Add chat error codes (`DIRECT_REQUIRES_FOLLOW`, `GROUP_MIN_MEMBERS`, `NOT_CONVERSATION_MEMBER`, `OWNER_TRANSFER_REQUIRED`, `VIDEO_DURATION_EXCEEDED`) in `TrueSeeBE/src/common/error-codes.ts`
- [X] T003 [P] Add Nest websocket deps (`@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`) in `TrueSeeBE/package.json`
- [X] T004 [P] Add mobile deps via Expo-compatible install: `socket.io-client`, `expo-sqlite`, `@react-native-community/netinfo` in `TrueSeeFE/package.json`
- [X] T005 [P] Add FE domain types in `TrueSeeFE/src/domain/conversation.ts`, `TrueSeeFE/src/domain/message.ts`, and `TrueSeeFE/src/domain/syncQueue.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Prisma schema, Nest modules, Socket gateway scaffold, FE routes/API stubs.

**CRITICAL**: No user story work until this phase completes.

- [X] T006 Extend Prisma with `Conversation`, `ConversationMember`, `Message`, `MessageMedia`, `MessageDeliveryReceipt`, `MessageReadReceipt` + enums in `TrueSeeBE/prisma/schema.prisma` (**cite** `data-model.md` `Conversation.type`, `Conversation.title`, `Conversation.directKey`, `Conversation.createdById`, `ConversationMember.role`, `ConversationMember.leftAt`, `ConversationMember.lastReadAt`, `ConversationMember.lastDeliveredAt`, `Message.clientMessageId`, `Message.kind`, `Message.body`, `MessageMedia.resourceType`, `MessageMedia.durationSeconds`, `MessageDeliveryReceipt.deliveredAt`, `MessageReadReceipt.readAt`)
- [X] T007 Generate migration in `TrueSeeBE/prisma/migrations/*_conversations_messages/` (**cite** `data-model.md` fields from T006)
- [X] T008 [P] Scaffold `TrueSeeBE/src/conversations/conversations.module.ts` (+ controller/service/repository/schemas stubs) and register in `TrueSeeBE/src/app.module.ts`
- [X] T009 [P] Scaffold `TrueSeeBE/src/messages/messages.module.ts` (+ controller/service/repository/schemas stubs) and register in `TrueSeeBE/src/app.module.ts`
- [X] T010 [P] Scaffold Socket.IO gateway auth + room join stubs in `TrueSeeBE/src/realtime/chat.gateway.ts` and `TrueSeeBE/src/realtime/realtime.module.ts`; register in `TrueSeeBE/src/app.module.ts`
- [X] T011 [P] Add Zod/DTO stubs matching `specs/006-messenger-group-chat/contracts/conversations-messages.openapi.yaml` in `TrueSeeBE/src/conversations/conversations.schemas.ts` and `TrueSeeBE/src/messages/messages.schemas.ts`
- [X] T012 [P] Add FE API/socket stubs in `TrueSeeFE/src/infrastructure/conversationsApi.ts`, `TrueSeeFE/src/infrastructure/messagesApi.ts`, and `TrueSeeFE/src/infrastructure/chatSocket.ts`
- [X] T013 [P] Add Expo routes `TrueSeeFE/app/(app)/messenger/[id].tsx`, `TrueSeeFE/app/(app)/messenger/new.tsx`, `TrueSeeFE/app/(app)/messenger/new-group.tsx` (list already at `TrueSeeFE/app/(app)/messenger.tsx`)

**Checkpoint**: Schema + modules + routes ready; stories can start.

---

## Phase 3: User Story 1 - Browse and Open Conversations (Priority: P1) 🎯 MVP

**Goal**: Conversation list with search, unread, empty state; open thread clears unread; start eligible direct chat entry points.
**Independent Test**: Seeded chats list by activity; search filters; open clears unread; ineligible peer not offered for new DM.

### Implementation for User Story 1

- [X] T014 [US1] Implement conversation list + create-direct (follow-edge gate, `directKey` reuse) in `TrueSeeBE/src/conversations/conversations.repository.ts` and `TrueSeeBE/src/conversations/conversations.service.ts` (**cite** `data-model.md` `Conversation.type`, `Conversation.directKey`, `Conversation.updatedAt`, `ConversationMember.userId`, `ConversationMember.leftAt`, `ConversationMember.lastReadAt`)
- [X] T015 [US1] Expose `GET/POST /conversations`, `GET /conversations/:id`, `POST /conversations/:id/read` in `TrueSeeBE/src/conversations/conversations.controller.ts` per `specs/006-messenger-group-chat/contracts/conversations-messages.openapi.yaml`
- [X] T016 [US1] Implement FE list/load/mark-read use-cases in `TrueSeeFE/src/application/messengerList.ts` (or equivalent) using `TrueSeeFE/src/infrastructure/conversationsApi.ts`
- [X] T017 [US1] Build `MessengerListScreen` (search, cards, unread, empty, recent-people row) in `TrueSeeFE/src/presentation/MessengerListScreen.tsx` and wire `TrueSeeFE/app/(app)/messenger.tsx`
- [X] T018 [US1] Build new-direct flow (eligible peers only) in `TrueSeeFE/src/presentation/NewChatScreen.tsx` and `TrueSeeFE/app/(app)/messenger/new.tsx`
- [X] T019 [US1] Add thread shell that loads conversation + calls mark-read on open in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx` and `TrueSeeFE/app/(app)/messenger/[id].tsx` (history/composer can be minimal until US2)

**Checkpoint**: List + open + unread clear + eligible new DM runnable.

---

## Phase 4: User Story 2 - Send and Receive 1-1 Text in Realtime (Priority: P1)

**Goal**: Direct text send/receive with Socket.IO + REST fallback; sender statuses sending→sent→delivered→read|failed.
**Independent Test**: A and B (follow edge) exchange text online within ~3s without refresh; statuses advance; non-member denied.

### Implementation for User Story 2

- [X] T020 [US2] Implement send/list messages with idempotent `(senderId, clientMessageId)` in `TrueSeeBE/src/messages/messages.repository.ts` and `TrueSeeBE/src/messages/messages.service.ts` (**cite** `data-model.md` `Message.clientMessageId`, `Message.kind`, `Message.body`, `Message.senderId`, `Message.conversationId`)
- [X] T021 [US2] Implement delivery + read receipt writes and read summaries in `TrueSeeBE/src/messages/messages.service.ts` (**cite** `data-model.md` `MessageDeliveryReceipt.messageId`, `MessageDeliveryReceipt.userId`, `MessageDeliveryReceipt.deliveredAt`, `MessageReadReceipt.messageId`, `MessageReadReceipt.userId`, `MessageReadReceipt.readAt`)
- [X] T022 [US2] Expose `GET/POST /conversations/:id/messages`, `GET /messages/sync`, `POST /messages/:id/delivered` in `TrueSeeBE/src/messages/messages.controller.ts`
- [X] T023 [US2] Wire Socket.IO `message:send`, `message:new`, `message:sent`, `message:delivered`, `message:receipt`, `conversation:join/leave` in `TrueSeeBE/src/realtime/chat.gateway.ts` per `specs/006-messenger-group-chat/contracts/socket-chat-events.md`
- [X] T024 [US2] Implement FE `chatSocket` connect/auth/join + event handlers in `TrueSeeFE/src/infrastructure/chatSocket.ts`
- [X] T025 [US2] Implement send-text + history + status mapping use-cases in `TrueSeeFE/src/application/messengerThread.ts` and `TrueSeeFE/src/infrastructure/messagesApi.ts`
- [X] T026 [US2] Complete thread UI bubbles, composer text send, status ticks (1:1 read) in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`

**Checkpoint**: Online 1-1 text + statuses work end-to-end.

---

## Phase 5: User Story 3 - Send Images and Short Videos (Priority: P1)

**Goal**: Chat image/video via Cloudinary; reject video &gt;30s client + server.
**Independent Test**: Send image 1-1; ≤30s video OK; &gt;30s rejected with clear reason.

### Implementation for User Story 3

- [X] T027 [US3] Extend upload sign purposes `chat_image` / `chat_video` in `TrueSeeBE/src/uploads/` (service/controller as existing pattern)
- [X] T028 [US3] Persist `MessageMedia` on send and enforce `durationSeconds` ≤30 in `TrueSeeBE/src/messages/messages.service.ts` (**cite** `data-model.md` `MessageMedia.cloudinaryPublicId`, `MessageMedia.secureUrl`, `MessageMedia.resourceType`, `MessageMedia.durationSeconds`, `Message.kind`)
- [X] T029 [US3] FE pick/upload/attach media + client duration gate in `TrueSeeFE/src/application/messengerMedia.ts` (or thread use-case) and composer in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`
- [X] T030 [US3] Render image/video bubbles in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`

**Checkpoint**: Media send + video rejection work.

---

## Phase 6: User Story 4 - Create and Use Group Chats (Priority: P1)

**Goal**: Group create (≥3), member messaging, owner rename/add/remove, leave + ownership transfer; group read N of M.
**Independent Test**: Create group of 3; all send/receive; &lt;3 rejected; owner transfer before leave; non-member denied.

### Implementation for User Story 4

- [X] T031 [US4] Implement group create/rename/members/leave/transfer in `TrueSeeBE/src/conversations/conversations.service.ts` and repository (**cite** `data-model.md` `Conversation.type`, `Conversation.title`, `ConversationMember.role`, `ConversationMember.leftAt`)
- [X] T032 [US4] Expose member/patch/transfer routes in `TrueSeeBE/src/conversations/conversations.controller.ts` per OpenAPI
- [X] T033 [US4] Ensure group send/history + `MessageReadSummary` (N of M) in `TrueSeeBE/src/messages/messages.service.ts` (**cite** `data-model.md` `MessageReadReceipt.userId`, `MessageReadReceipt.readAt`)
- [X] T034 [US4] Emit `conversation:updated` on membership/title changes from `TrueSeeBE/src/realtime/chat.gateway.ts` / conversations service hooks
- [X] T035 [US4] New-group UI (≥3 including self) in `TrueSeeFE/src/presentation/NewGroupScreen.tsx` and `TrueSeeFE/app/(app)/messenger/new-group.tsx`
- [X] T036 [US4] Group thread title, read-by N of M UI, and owner manage affordances in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx` (and small manage sheet/screen under `TrueSeeFE/src/presentation/` if needed)

**Checkpoint**: Group create + chat + manage flows runnable.

---

## Phase 7: User Story 5 - Offline Compose and Sync (Priority: P1)

**Goal**: SQLite cache + `sync_queue` for outbound messages; survive kill; auto-flush on reconnect; per-user partition.
**Independent Test**: Offline send → kill → reopen pending → online once to peer; other account on device cannot see queue.

### Implementation for User Story 5

- [X] T037 [US5] Implement SQLite messenger store (conversations/messages cache + `sync_queue`) in `TrueSeeFE/src/infrastructure/sqliteMessengerStore.ts` (**cite** `data-model.md` offline `sync_queue` fields `userId`, `opType`, `payloadJson`, `status`, `attempts`, `nextAttemptAt` and local message `syncStatus`)
- [X] T038 [US5] Wire NetInfo + queue flush / `GET /messages/sync` merge in `TrueSeeFE/src/application/messengerSync.ts` (or sync engine module under `TrueSeeFE/src/application/`)
- [X] T039 [US5] Route outbound text (and retained media) through queue with **sending**/failed/retry in `TrueSeeFE/src/application/messengerThread.ts` and `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`
- [X] T040 [US5] Ensure list/thread read from cache when offline in `TrueSeeFE/src/presentation/MessengerListScreen.tsx` and `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`; block online-only group admin mutations with clear UX

**Checkpoint**: SC-005 offline walkthrough passes.

---

## Phase 8: User Story 6 - Thread Chrome and Navigation Polish (Priority: P2)

**Goal**: Mockup chrome fidelity — back, presence cue (best-effort), thumbs-up send, disabled call/video, BottomNav active.
**Independent Test**: Back to list; thumbs-up sends 👍; call icons inert; Messages tab active on messenger routes.

### Implementation for User Story 6

- [X] T041 [P] [US6] Polish thread header (back, title, optional presence, disabled call/video) in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`
- [X] T042 [P] [US6] Wire composer thumbs-up to normal text send path in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`
- [X] T043 [US6] Confirm BottomNav Messages active state for nested messenger routes in `TrueSeeFE/src/presentation/BottomNav.tsx`

**Checkpoint**: Mockup regions map without explanation (SC-006).

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Hardening, docs, quickstart validation.

- [X] T044 [P] Add BE integration tests for follow-gated direct, group min members, idempotent `clientMessageId`, video duration, membership 403 in `TrueSeeBE/test/integration/conversations-messages.spec.ts` (or split files under `TrueSeeBE/test/integration/`)
- [X] T045 [P] Cursor pagination + index sanity for list/history in `TrueSeeBE/src/conversations/conversations.repository.ts` and `TrueSeeBE/src/messages/messages.repository.ts`
- [X] T046 Run full device walkthrough in `specs/006-messenger-group-chat/quickstart.md` (SC-001–SC-007) and fix gaps
- [X] T047 [P] English copy / empty & error states pass in `TrueSeeFE/src/presentation/MessengerListScreen.tsx` and `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → blocks all stories
- **US1 (Phase 3)** → list/open foundation for later UI
- **US2 (Phase 4)** → depends on US1 thread shell; enables realtime text
- **US3 (Phase 5)** → extends US2 send path with media
- **US4 (Phase 6)** → can start after Foundational on BE; FE group UI best after US2 thread
- **US5 (Phase 7)** → after US2 send path (queues same API); media offline after US3
- **US6 (Phase 8)** → after US2 thread exists
- **Polish (Phase 9)** → after desired stories

### User Story Dependencies

| Story | Depends on | Independently testable after |
| --- | --- | --- |
| US1 | Foundation | List/search/unread/new DM |
| US2 | US1 shell + Foundation | Online 1-1 text + statuses |
| US3 | US2 send | Image/video + duration reject |
| US4 | Foundation (BE); US2 (FE thread) | Group create/chat/manage |
| US5 | US2 (+ US3 for media queue) | Offline queue + sync |
| US6 | US2 | Chrome polish only |

### Parallel Opportunities

- T002–T005 (Setup) in parallel
- T008–T013 (Foundational scaffolds) in parallel after T007
- T041–T042 (US6) in parallel
- T044–T045, T047 (Polish) in parallel after stories
- BE US4 group APIs can proceed while FE finishes US2/US3 if staffed

### Parallel Example: Foundational

```text
Task: "Scaffold conversations module in TrueSeeBE/src/conversations/"
Task: "Scaffold messages module in TrueSeeBE/src/messages/"
Task: "Scaffold realtime gateway in TrueSeeBE/src/realtime/"
Task: "Add FE API/socket stubs in TrueSeeFE/src/infrastructure/"
Task: "Add Expo messenger nested routes in TrueSeeFE/app/(app)/messenger/"
```

### Parallel Example: User Story 2

```text
Task: "Wire Socket.IO events in TrueSeeBE/src/realtime/chat.gateway.ts"
Task: "Implement FE chatSocket in TrueSeeFE/src/infrastructure/chatSocket.ts"
```

---

## Implementation Strategy

### MVP First (US1 + US2)

1. Complete Setup + Foundational
2. Complete US1 (list/open/unread/new DM)
3. Complete US2 (realtime 1-1 text + statuses)
4. **STOP and VALIDATE** on two accounts (SC-001)
5. Then US3 → US4 → US5 → US6 → Polish

### Incremental Delivery

1. Foundation ready
2. US1 → demo list
3. US2 → demo chat MVP
4. US3 → media
5. US4 → groups
6. US5 → offline (required for feature done)
7. US6 → mockup polish
8. Quickstart SC-001–SC-007

### Notes

- Socket never sole durability — REST send/sync always available
- Group admin mutations online-only; message queue mandatory
- No LiveKit / FCM in this feature
- Cite `data-model.md` constraints at implement time; do not contradict canonical fields
