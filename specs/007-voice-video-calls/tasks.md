# Tasks: 1-1 Voice & Video Calls

**Input**: Design documents from `/specs/007-voice-video-calls/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: Included — Constitution VII + `plan.md` require Jest coverage for call state machine, DIRECT authz, busy, peer-unavailable, 20s miss, and conversation-scoped history before/with implementation.  
**Organization**: Tasks grouped by user story. Existing `CallsModule` / LiveKit UI may already exist; tasks mean **implement or align** to the clarified plan (20s miss, peer occupancy, per-user busy, per-DM history, 15m tokens).  
**Note**: `setup-tasks.ps1` on `main` resolved feature `008`; this file targets **`007-voice-video-calls`** to match this session’s clarify/plan.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no direct dependency)
- **[Story]**: User story label (`US1`–`US4`)
- Every task includes exact file path(s)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Deps, env, error codes, FE domain types, native LiveKit plugins.

- [X] T001 Confirm feature ownership and gap list vs clarified spec in `specs/007-voice-video-calls/tasks.md`
- [X] T002 [P] Ensure `livekit-server-sdk` is pinned in `TrueSeeBE/package.json` / lockfile
- [X] T003 [P] Ensure LiveKit RN deps + Expo plugins pinned in `TrueSeeFE/package.json` / lockfile (`livekit-client`, `@livekit/react-native`, `@livekit/react-native-webrtc`, `@livekit/react-native-expo-plugin`, `@config-plugins/react-native-webrtc`)
- [X] T004 [P] Ensure LiveKit env trio all-or-nothing in `TrueSeeBE/src/config/env.schema.ts` and document in `TrueSeeBE/.env.example`
- [X] T005 [P] Add/confirm call error codes including `CALL_PEER_UNAVAILABLE` in `TrueSeeBE/src/common/error-codes.ts`
- [X] T006 [P] Add FE domain call types in `TrueSeeFE/src/domain/call.ts`
- [X] T007 [P] Ensure `app.json` camera/mic usage strings + LiveKit/WebRTC plugins and `registerGlobals()` in `TrueSeeFE/app/_layout.tsx`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Prisma `Call`, Nest module scaffold, gateway occupancy helper, FE API/socket stubs, routes.

**CRITICAL**: No user story work until this phase completes.

- [X] T008 Align Prisma `Call` + enums/`indexes`/`@@unique([livekitRoomName])` in `TrueSeeBE/prisma/schema.prisma` (**cite** `data-model.md` `Call.conversationId`, `Call.callerId`, `Call.calleeId`, `Call.mediaType`, `Call.status`, `Call.livekitRoomName`, `Call.startedAt`, `Call.endedAt`, `Call.createdAt`, `Call.updatedAt`)
- [X] T009 Generate/update migration under `TrueSeeBE/prisma/migrations/` for Call indexes + unique room name (**cite** `data-model.md` `Call.livekitRoomName` and busy/history indexes)
- [X] T010 [P] Scaffold/confirm `TrueSeeBE/src/calls/` module (controller, service, repository, schemas, dto, module) and register in `TrueSeeBE/src/app.module.ts`
- [X] T011 [P] Add Zod list/start schemas matching `specs/007-voice-video-calls/contracts/calls.openapi.yaml` in `TrueSeeBE/src/calls/calls.schemas.ts` (require `conversationId` on list)
- [X] T012 Add `isUserConnected(userId)` (+ keep `emitToUser`) in `TrueSeeBE/src/realtime/chat.gateway.ts` per `specs/007-voice-video-calls/contracts/socket-call-events.md`
- [X] T013 [P] FE `TrueSeeFE/src/infrastructure/callsApi.ts` and call event handlers in `TrueSeeFE/src/infrastructure/chatSocket.ts`
- [X] T014 [P] FE use cases in `TrueSeeFE/src/application/calls.ts` and wire deps in `TrueSeeFE/src/presentation/deps.tsx` / `TrueSeeFE/app/_layout.tsx`
- [X] T015 [P] Ensure routes `TrueSeeFE/app/(app)/call/[id].tsx`; remove or stop linking global `TrueSeeFE/app/(app)/calls/index.tsx` as primary history (per-DM only)

**Checkpoint**: Schema + Calls module + occupancy helper + FE stubs ready.

---

## Phase 3: User Story 1 - Start a video call from a 1-1 chat (Priority: P1) 🎯 MVP

**Goal**: DIRECT video call from chat header → incoming UI → accept → LiveKit video + mute/camera-off/on → end; type stays VIDEO.  
**Independent Test**: Two online demo accounts in a DM; A video-calls B; B accepts; both see streams; end leaves metadata history.

### Tests for User Story 1

> Write these first; ensure they fail against gaps before aligning implementation.

- [X] T016 [P] [US1] Integration tests: DIRECT-only start, LiveKit token on start/accept, `CALLS_NOT_CONFIGURED` when env unset in `TrueSeeBE/test/integration/calls-video-lifecycle.spec.ts`
- [X] T017 [P] [US1] Unit/integration: accept → CONNECTING → connected → ENDED state path in `TrueSeeBE/test/integration/calls-video-lifecycle.spec.ts` (**cite** `data-model.md` `Call.status`, `Call.startedAt`, `Call.endedAt`)

### Implementation for User Story 1

- [X] T018 [US1] Implement start/accept/end/connected + LiveKit JWT (TTL 15m, room `call_{id}`, identity = user UUID) in `TrueSeeBE/src/calls/calls.service.ts` and `TrueSeeBE/src/calls/calls.repository.ts` (**cite** `data-model.md` `Call.mediaType`, `Call.status`, `Call.livekitRoomName`, `Call.startedAt`, `Call.endedAt`)
- [X] T019 [US1] Expose `POST /calls`, `POST /calls/:id/accept|end|connected`, `GET /calls/:id/token` in `TrueSeeBE/src/calls/calls.controller.ts` per `specs/007-voice-video-calls/contracts/calls.openapi.yaml`; emit `call:incoming|accepted|ended` via gateway
- [X] T020 [US1] Wire DIRECT header video CTA + navigate to call route in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`
- [X] T021 [US1] Build `IncomingCallHost` accept path in `TrueSeeFE/src/presentation/IncomingCallHost.tsx` (or equivalent under `TrueSeeFE/src/presentation/`)
- [X] T022 [US1] Build video `CallScreen` (LiveKitRoom, remote/local video, mute, camera off/on, end, mark connected) in `TrueSeeFE/src/presentation/CallScreen.tsx` and `TrueSeeFE/app/(app)/call/[id].tsx` per `specs/007-voice-video-calls/contracts/mobile-call-screens.md` — no voice↔video type switch; **cite** `data-model.md` `Call.mediaType`

**Checkpoint**: Video call MVP walkthrough works when LiveKit env is set (SC-001).

---

## Phase 4: User Story 2 - Start a voice call (Priority: P1)

**Goal**: Voice-only start/accept; mic mute/end; no camera required; no mid-call upgrade to video.  
**Independent Test**: Voice call completes without camera; UI has no upgrade-to-video action.

### Tests for User Story 2

- [X] T023 [P] [US2] Integration test: start with `mediaType=VOICE` issues token and rejects camera-required assumptions in `TrueSeeBE/test/integration/calls-voice.spec.ts` (**cite** `data-model.md` `Call.mediaType`)

### Implementation for User Story 2

- [X] T024 [US2] Ensure start path accepts `VOICE` and never mutates `mediaType` after create in `TrueSeeBE/src/calls/calls.service.ts` (**cite** `data-model.md` `Call.mediaType`)
- [X] T025 [US2] DIRECT header voice CTA in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`
- [X] T026 [US2] Voice mode in `TrueSeeFE/src/presentation/CallScreen.tsx` (audio only, mute/end, no upgrade-to-video control)

**Checkpoint**: Voice call SC-002 satisfied.

---

## Phase 5: User Story 3 - Reject / miss / fail (Priority: P1)

**Goal**: Reject → `REJECTED`; unanswered deliverable ring → `MISSED` at **20s**; peer offline → immediate `FAILED`/`CALL_PEER_UNAVAILABLE`; busy → `CALL_BUSY` without interrupting active call; permission denial non-crash.  
**Independent Test**: Reject recorded; miss at 20s; offline peer fail-fast; busy blocked; denied permissions show clear error.

### Tests for User Story 3

- [X] T027 [P] [US3] Integration: reject → `REJECTED`; fake-timer 20s → `MISSED` + `call:ended` in `TrueSeeBE/test/integration/calls-reject-miss.spec.ts` (**cite** `data-model.md` `Call.status`, `Call.endedAt`)
- [X] T028 [P] [US3] Integration: peer not connected → `CALL_PEER_UNAVAILABLE` / `FAILED` without miss timer in `TrueSeeBE/test/integration/calls-peer-unavailable.spec.ts`
- [X] T029 [P] [US3] Integration: per-user busy (`CALL_BUSY`) when caller or callee already active in `TrueSeeBE/test/integration/calls-busy.spec.ts` (**cite** `data-model.md` active `Call.status` values)

### Implementation for User Story 3

- [X] T030 [US3] Set ring miss timer to **20_000** ms and emit ended on miss in `TrueSeeBE/src/calls/calls.service.ts` (**cite** `data-model.md` `Call.status` `MISSED`)
- [X] T031 [US3] On start, call `ChatGateway.isUserConnected(calleeId)`; if false, fail with `CALL_PEER_UNAVAILABLE` / `FAILED` and do not schedule miss in `TrueSeeBE/src/calls/calls.service.ts` + `TrueSeeBE/src/calls/calls.controller.ts`
- [X] T032 [US3] Replace conversation-only busy with per-user active-call lookup in `TrueSeeBE/src/calls/calls.repository.ts` and enforce in `TrueSeeBE/src/calls/calls.service.ts` (**cite** `data-model.md` `Call.callerId`, `Call.calleeId`, `Call.status`)
- [X] T033 [US3] Implement reject endpoint + socket `call:rejected` in `TrueSeeBE/src/calls/calls.service.ts` / `TrueSeeBE/src/calls/calls.controller.ts`
- [X] T034 [US3] Incoming reject UI + ended/missed handling in `TrueSeeFE/src/presentation/IncomingCallHost.tsx`
- [X] T035 [US3] Map `CALL_PEER_UNAVAILABLE`, `CALL_BUSY`, `CALLS_NOT_CONFIGURED`, permission denial to clear non-crash UX in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx` and `TrueSeeFE/src/presentation/CallScreen.tsx`

**Checkpoint**: SC-003–SC-006 behaviors demonstrable.

---

## Phase 6: User Story 4 - Call history (Priority: P2)

**Goal**: Per-DM cursor-paginated metadata history from the 1-1 thread; no global Calls tab.  
**Independent Test**: DM1 history shows only DM1 calls; first page loads via cursor; other DM’s calls absent.

### Tests for User Story 4

- [X] T036 [P] [US4] Integration: `GET /calls` requires `conversationId`, membership authz, cursor page in `TrueSeeBE/test/integration/calls-history.spec.ts` (**cite** `data-model.md` `Call.conversationId`, `Call.createdAt`)

### Implementation for User Story 4

- [X] T037 [US4] Implement `listForConversation` with required `conversationId` + composite cursor in `TrueSeeBE/src/calls/calls.repository.ts` and `TrueSeeBE/src/calls/calls.service.ts` (**cite** `data-model.md` `Call.conversationId`, `Call.createdAt`, `Call.id`)
- [X] T038 [US4] Expose `GET /calls?conversationId&cursor&limit` in `TrueSeeBE/src/calls/calls.controller.ts` per OpenAPI
- [X] T039 [US4] FE list API + use case requiring `conversationId` in `TrueSeeFE/src/infrastructure/callsApi.ts` and `TrueSeeFE/src/application/calls.ts`
- [X] T040 [US4] Per-DM history UI opened from thread (sheet/screen) in `TrueSeeFE/src/presentation/CallHistoryScreen.tsx` (or `CallHistorySheet`) + entry in `TrueSeeFE/src/presentation/ChatThreadScreen.tsx`; remove messenger-list global `/calls` entry in `TrueSeeFE/src/presentation/MessengerListScreen.tsx`

**Checkpoint**: SC-007 satisfied; global Calls tab not required.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Docs, OpenAPI sync, architecture, quickstart validation.

- [X] T041 [P] Sync Nest OpenAPI/Swagger decorators for Calls with `specs/007-voice-video-calls/contracts/calls.openapi.yaml`
- [X] T042 [P] Update `ARCHITECTURE.md` for CallsModule, LiveKit, `/chat` call events
- [X] T043 [P] Ensure `TrueSeeBE/.env.example` lists LiveKit vars; note dev-client rebuild in `README.md` or `run.md`
- [X] T044 Run `specs/007-voice-video-calls/quickstart.md` scenarios A–G and record pass/fail in phase notes
- [X] T045 [P] Lint/typecheck `TrueSeeBE` and `TrueSeeFE`; fix regressions from call changes

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: None
- **Foundational (Phase 2)**: Depends on Setup — **blocks all stories**
- **US1 (Phase 3)**: After Foundational — MVP
- **US2 (Phase 4)**: After Foundational; shares CallScreen/service with US1 (prefer after US1 MVP)
- **US3 (Phase 5)**: After Foundational; needs start/accept paths (prefer after US1)
- **US4 (Phase 6)**: After Foundational; history benefits from US1–3 producing rows
- **Polish (Phase 7)**: After desired stories complete

### User Story Dependencies

- **US1 (P1)**: No dependency on US2–4
- **US2 (P1)**: Independently testable; reuses US1 LiveKit shell
- **US3 (P1)**: Independently testable reject/miss/fail; uses start from US1
- **US4 (P2)**: Independently testable with seeded Call rows

### Parallel Opportunities

- T002–T007 setup in parallel
- T010–T011, T013–T015 foundational FE/BE stubs in parallel after T008–T009 / T012 as needed
- T016–T017, T023, T027–T029, T036 tests in parallel within their stories
- US2 UI (T025–T026) can parallel US3 backend (T030–T033) once US1 shell exists

### Parallel Example: User Story 3

```bash
Task: "Integration: reject/miss in TrueSeeBE/test/integration/calls-reject-miss.spec.ts"
Task: "Integration: peer unavailable in TrueSeeBE/test/integration/calls-peer-unavailable.spec.ts"
Task: "Integration: busy in TrueSeeBE/test/integration/calls-busy.spec.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup  
2. Phase 2 Foundational  
3. Phase 3 US1 (tests → service → REST/socket → FE video)  
4. **STOP** — validate SC-001  

### Incremental Delivery

1. US1 video MVP  
2. US2 voice  
3. US3 reject/miss/peer/busy  
4. US4 per-DM history  
5. Polish + quickstart A–G  

### Suggested MVP scope

**US1 only** (video accept→connect→end with LiveKit configured).

---

## Notes

- Align existing 45s miss → 20s; conversation busy → per-user busy; global history → required `conversationId`; add peer occupancy.
- Do not add FCM missed-call push, group calls, or recording.
- Branch on machine-readable error `code` only on the client.
- Commit after each task or logical group when owner requests commits.
