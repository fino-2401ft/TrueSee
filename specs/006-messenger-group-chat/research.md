# Research: Messenger (Direct + Group Chat)

**Feature**: `006-messenger-group-chat`  
**Date**: 2026-12-03  
**Inputs**: [spec.md](./spec.md) (clarifications Session 2026-12-03), Constitution 1.0.1, PRD chat/Socket/SQLite, ARCHITECTURE § offline + realtime.

## Decisions

### 1. Transport: Socket.IO + REST (not polling-only)

- **Decision**: Authenticated Socket.IO namespace for live `message:new`, `message:sent`, delivery/read receipts, typing optional; REST for conversation CRUD, history, cursor sync, and durable send/ack fallback.
- **Rationale**: Constitution III / PRD specify Socket.IO; SC-001 needs sub-3s peer visibility; Socket never sole durability (Constitution IV).
- **Alternatives considered**: Long-poll only (simpler, fails latency/mockup feel); raw WS without Socket.IO (more glue, not on approved stack).

### 2. Offline: expo-sqlite + NetInfo + sync_queue (required)

- **Decision**: Persist outbound message ops in SQLite `sync_queue` with `clientMessageId`; flush on reconnect; merge server cursor after flush. Group admin mutations online-only (no queue).
- **Rationale**: Clarification Session Q1 = A (offline required); Constitution IV; SC-005.
- **Alternatives considered**: Online-only send (rejected by clarify); AsyncStorage queue (no structured query/index for per-user partition).

### 3. Direct eligibility: follow either direction

- **Decision**: Create/open direct only if `Follow` exists where `followerId`/`followingId` is the pair in either orientation. Mutual follow not required. Search for new DM filters to eligible users.
- **Rationale**: Clarification Q2 = A.
- **Alternatives considered**: Mutual-only; anyone with prior thread; open to all users.

### 4. Unread: clear on open (not viewport)

- **Decision**: Opening a conversation (screen focus / join room) marks messages from others as read for the viewer and emits read receipts. List unread = messages after member `lastReadAt` (or equivalent watermark).
- **Rationale**: Clarification Q3 = A; matches FR-010 / mockup badge behavior.
- **Alternatives considered**: Mark only when bubble visible; explicit “Mark as read” button.

### 5. Status ladder: sending → sent → delivered → read | failed

- **Decision**:
  - **sending**: local SQLite / optimistic UI before server ack.
  - **sent**: server persisted + `message:sent` / REST 201 with server id.
  - **delivered**: ≥1 eligible recipient device acknowledged receipt (socket `message:delivered` or REST sync) — for 1:1 means peer; for group means at least one other member delivered (UI may still show aggregate; read UI is per FR-011c).
  - **read**: peer opened thread (1:1) or per-member read rows (group).
  - **failed**: terminal after retry budget / permanent 4xx; user can retry (new or same clientMessageId per idempotent rules).
- **Rationale**: Clarification Q4 = C.
- **Alternatives considered**: sent-only ticks; binary unread.

### 6. Group read UI: per-member + “Read by N of M”

- **Decision**: Persist `MessageReadReceipt(messageId, userId, readAt)` (or watermark per member + expand on demand). Thread footer/detail shows count and member list excluding sender.
- **Rationale**: Clarification Q5 = C.
- **Alternatives considered**: Aggregate only; last-reader only.

### 7. Nest module split

- **Decision**: `ConversationsModule` (list, create direct/group, members, leave, transfer ownership, mark-read watermark) + `MessagesModule` (send, history, sync, media attach, receipt writes) + `RealtimeModule` (Socket.IO gateway, JWT auth, room `conversation:{id}`).
- **Rationale**: Constitution II module list; keep gateway out of fat controllers.
- **Alternatives considered**: Single ChatModule (rejected vs constitution naming).

### 8. Idempotency key

- **Decision**: Unique constraint `(senderId, clientMessageId)` on `Message`. Duplicate send returns existing message (200/201 idempotent). Client generates UUID v4 before enqueue.
- **Rationale**: Constitution IV / PRD; prevents double-send on flaky sync.
- **Alternatives considered**: Idempotency-Key header only (harder for socket path).

### 9. Direct conversation uniqueness

- **Decision**: For `type=DIRECT`, store canonical `userLowId`/`userHighId` (ordered pair) with unique index, or unique on sorted member pair via application transaction + check. Prefer explicit `directKey` string `"min:max"` unique nullable.
- **Rationale**: FR-003; avoids duplicate DMs.
- **Alternatives considered**: Soft-dedupe in list only (racey).

### 10. Chat media

- **Decision**: Reuse Cloudinary signed upload; add purpose `chat_image` / `chat_video` (or extend existing post media with `context=chat`). Server validates video duration ≤30s from client-declared metadata + optional Cloudinary duration field; reject `VIDEO_DURATION_EXCEEDED`.
- **Rationale**: FR-008; existing UploadModule patterns from feed.
- **Alternatives considered**: Base64 in socket (oversized); separate CDN.

### 11. Presence / typing

- **Decision**: Light optional `typing` events in-room only; no persistent presence DB required for MVP beyond “delivered when socket acks”. Call buttons remain non-functional placeholders.
- **Rationale**: Spec out-of-scope for LiveKit; typing is mockup polish if timeboxed in tasks.
- **Alternatives considered**: Full presence service (defer).

### 12. Dependency versions (pin at implement)

- **Decision**: Add backend `socket.io` + Nest websocket packages compatible with Nest 12; mobile `socket.io-client` matching server major; `expo-sqlite` Expo 58-compatible; `@react-native-community/netinfo` Expo-compatible. Exact versions chosen during `/speckit-implement` via `npx expo install` / Nest docs.
- **Rationale**: Constitution III pin-at-add; avoid wrong majors in plan.
- **Alternatives considered**: Pre-pinning guessed versions (risky).

## Resolved clarifications

| Topic | Resolution |
| --- | --- |
| Offline messaging | Required — SQLite queue + auto-sync |
| Who can DM | Follow edge either way |
| When unread clears | On conversation open |
| Sender statuses | Full ladder + failed |
| Group read | Per-member + N of M |

## Open items for implement (not blockers)

- Exact Nest gateway folder name (`realtime/` vs `chat-gateway/`) — prefer `realtime/`.
- Whether delivered requires *all* group members vs *any* for the single “delivered” tick — **Decision for UI**: 1:1 uses peer delivered; group primary ticks advance to delivered when server accepts and at least one other member is not the only audience; **read** remains the detailed group signal (FR-011c). Document in contracts.
