# Implementation Plan: Messenger (Direct + Group Chat)

**Branch**: `006-messenger-group-chat` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/006-messenger-group-chat/spec.md` (clarified 2026-12-03)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Deliver in-app Messenger matching owner mockups: conversation list (search, unread, recent-people row), direct + group threads (text/image/video ≤30s), follow-gated start of direct chats, full sender status ladder (**sending → sent → delivered → read / failed**) with **per-member read detail in groups**, and **mandatory offline message queue + auto-sync** (SQLite + shared sync queue semantics). Realtime via Socket.IO; PostgreSQL remains source of truth; REST cursor sync on reconnect. Call/video UI placeholders only; no FCM chat push.

Decisions: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript (`strict`) on Node.js 22 LTS (backend + mobile).

**Primary Dependencies**:
- Backend (existing): NestJS 12.6, Prisma 7.10, Zod, nestjs-pino, Cloudinary uploads.
- Backend (new, justified): `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io` — approved stack realtime channel (Constitution III / PRD).
- Mobile (existing): Expo SDK 58 / RN 0.88, Expo Router, Zustand, expo-image-picker, SecureStore.
- Mobile (new, justified): `socket.io-client`, `expo-sqlite`, `@react-native-community/netinfo` — offline queue + reconnect required by clarified FR-012.

**Storage**:
- PostgreSQL: `Conversation`, `ConversationMember`, `Message`, `MessageMedia`, delivery/read receipt tables (see data-model).
- SQLite on device: cached conversations/messages + `sync_queue` for outbound message ops (per-user partitioned).

**Testing**:
- Backend Jest unit + integration: direct/group create rules, membership authz, idempotent `clientMessageId`, video duration reject, mark-read/unread, follow-gated direct create.
- Mobile: RNTL for list/thread chrome; manual two/three-account device walkthrough per [quickstart.md](./quickstart.md); offline kill-app sync scenario.

**Target Platform**: Nest API + Android Expo dev-client (iOS optional).

**Project Type**: Mobile app + API (`TrueSeeFE` + `TrueSeeBE`).

**Performance Goals**:
- Online text E2E visible on peer within 3 s local network (SC-001).
- Conversation list and message page p95 &lt; 500 ms on seeded data (Constitution IX).
- Cursor pagination; no N+1 on list endpoints.

**Constraints**:
- Auth required on all chat REST/socket namespaces.
- Direct create only if follow edge either direction; one direct conversation per unordered pair.
- Group create ≥3 members including creator; owner transfer before owner leave.
- Video ≤30 s enforced client + server (`VIDEO_DURATION_EXCEEDED`).
- Idempotent `(senderId, clientMessageId)`; Socket.IO never sole durability.
- Offline message queue mandatory; group admin mutations online-only.
- No LiveKit/FCM in this feature.
- Owner-requested pull-forward of PRD chat phases 10–12 + offline offline (Principle I justified).

**Scale/Scope**:
- New modules: `ConversationsModule`, `MessagesModule` (+ Socket gateway).
- Mobile: Messenger list, thread, new-chat/group flows, SQLite sync engine slice for messages.
- Extend uploads purpose for chat media if needed.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution version: **1.0.1**.

| Principle | Pre-research | Post-design | Evidence |
| --- | --- | --- | --- |
| I. Phase-Gated Delivery | PASS (justified) | PASS (justified) | Owner-specified messenger+group+offline; calls/push out of scope. Complexity Tracking. |
| II. Modular / Clean Layering | PASS | PASS | Conversations + Messages modules; gateway thin; mobile domain/application/infrastructure. |
| III. Approved Stack | PASS | PASS | Socket.IO + SQLite + NetInfo are constitution/PRD-approved; versions pinned at implement. |
| IV. Offline-First Integrity | PASS | PASS | `clientMessageId`, SQLite queue, idempotent server unique, REST resync. |
| V. Security by Default | PASS | PASS | Membership checks on every read/send; auth on REST/socket; no secrets in client. |
| VI. Privacy / Deepfake | PASS | PASS | No deepfake; chat media retention via existing upload rules; no account labeling. |
| VII. Test-First Core Logic | PASS | PASS | Idempotency, membership, follow-gate, duration validation tested. |
| VIII. Code Quality | PASS | PASS | Strict TS, thin controllers, English docs/UI. |
| IX. Performance | PASS | PASS | Cursor pagination + indexes on conversations/messages. |
| X. Documentation | PASS | PASS | plan/research/data-model/contracts/quickstart. |
| XI. Agent Conduct | PASS | PASS | New deps recorded; no LiveKit early. |

**Gate result**: PASS (with documented Principle I owner exception).

## Project Structure

### Documentation (this feature)

```text
specs/006-messenger-group-chat/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── conversations-messages.openapi.yaml
│   ├── socket-chat-events.md
│   └── mobile-messenger-screens.md
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
TrueSee/
├── TrueSeeBE/
│   ├── prisma/ ~schema + migration conversations_messages
│   ├── src/
│   │   ├── + conversations/   # CRUD list, direct, group, members, leave, transfer, mark-read
│   │   ├── + messages/        # send, history, sync, receipts; uses Conversations membership
│   │   ├── + realtime/        # Socket.IO gateway (auth, rooms, message:new/sent, receipts, presence light)
│   │   ├── ~ uploads/         # chat IMAGE/VIDEO signature purpose + duration check
│   │   └── ~ app.module.ts
│   └── test/ integration conversations-*, messages-*
│
└── TrueSeeFE/
    ├── app/(app)/ ~messenger.tsx, + messenger/[id].tsx, + messenger/new.tsx, + messenger/new-group.tsx
    ├── src/
    │   ├── domain/+ conversation.ts, message.ts, syncQueue.ts
    │   ├── application/+ messenger use cases, sync engine message ops
    │   ├── infrastructure/+ conversationsApi, messagesApi, chatSocket, sqliteMessengerStore
    │   └── presentation/+ MessengerListScreen, ChatThreadScreen, NewChat/Group screens
    └── ~ BottomNav already routes /messenger
```

**Structure Decision**: Keep two-project layout. Split Nest **Conversations** vs **Messages** per constitution module list; shared Socket gateway under `realtime/`. Mobile Clean Architecture preserved; SQLite + NetInfo only in infrastructure.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Principle I — spans PRD Phases 10–12 + offline offline in one feature | Owner `/speckit-specify` + clarify required offline + group in one delivery | Splitting would delay mockup demo; FCM/calls still deferred |
| New runtime deps (socket.io*, expo-sqlite, netinfo) | Clarified realtime + mandatory offline | Polling-only fails SC-001; omitting SQLite fails SC-005 / Constitution IV |
