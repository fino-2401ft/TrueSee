# Research: 1-1 Voice & Video Calls

**Feature**: `007-voice-video-calls`  
**Date**: 2026-12-06  
**Inputs**: [spec.md](./spec.md) (clarifications Session 2026-12-06), Constitution 1.0.1, PRD FR-CALL-01–03, messenger `/chat` patterns from feature 006.

## Decisions

### 1. Media stack: LiveKit + WebRTC (approved)

- **Decision**: LiveKit Cloud or self-hosted SFU for A/V; Nest issues Access Tokens via `livekit-server-sdk`; Expo uses `@livekit/react-native` + WebRTC config plugins; **dev client required**.
- **Rationale**: Constitution III forbids custom WebRTC signaling protocols and locks LiveKit for Phase 14; Cloudinary must not carry call streams.
- **Alternatives considered**: Agora/Twilio (stack lock); raw WebRTC mesh (scale/NAT pain, custom signaling prohibited).

### 2. Signaling: REST mutations + Socket.IO notify on `/chat`

- **Decision**: Create/accept/reject/end/connected/token via authenticated REST under `/api/v1/calls`. Server pushes `call:incoming|accepted|rejected|ended` to `user:{userId}` rooms on the existing `/chat` namespace. No client→server call socket RPCs.
- **Rationale**: Clarified FR-006 allows same chat namespace; reuses JWT socket auth and `emitToUser`; REST keeps authz and durable status transitions in one place (Constitution IV — socket never sole durability).
- **Alternatives considered**: Dedicated `/calls` namespace (extra auth glue); fully socket-driven lifecycle (harder to test/idempotent).

### 3. LiveKit env: all-or-nothing trio

- **Decision**: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` — Zod boot refine like Cloudinary; runtime `requireLiveKit()` → `CALLS_NOT_CONFIGURED` (503) if unset.
- **Rationale**: FR-007 / SC-004; mirror existing upload config discipline (Constitution V).
- **Alternatives considered**: Partial env with silent degrade (ambiguous failures).

### 4. Token TTL and room naming

- **Decision**: Access token TTL **15 minutes**; refresh via `GET /calls/:id/token` for participants of non-terminal calls. Room name `call_{callId}` (opaque UUID-based). Participant `identity` = user UUID (no PII in identity/room).
- **Rationale**: Spec “short-lived”; LiveKit docs favor short TTL with refresh; opaque IDs avoid PII in LiveKit logs.
- **Alternatives considered**: 1h TTL (weaker); embedding display names in identity (PII risk).

### 5. Ring timeout: 20 seconds → MISSED

- **Decision**: Server-side timer from `RINGING`; if still `RINGING` after **20s**, set `MISSED`, set `endedAt`, emit `call:ended` to both parties.
- **Rationale**: Clarification Session Q1.
- **Alternatives considered**: 30/45/60s; client-only timeout (skew / kill-app unsafe).

### 6. Peer unavailable: Socket.IO occupancy fail-fast

- **Decision**: Before creating a ringing call (or immediately after create before emit), `ChatGateway` checks whether room `user:{calleeId}` has ≥1 connected socket (`fetchSockets` / equivalent). If zero → persist/end as `FAILED` with code `CALL_PEER_UNAVAILABLE` and clear message; **do not** schedule miss timer; **do not** wait 20s.
- **Rationale**: Clarification Q2 / FR-008 / SC-005; FCM out of scope.
- **Alternatives considered**: Always ring 20s (fake miss); block in UI only without server check (racey); full presence DB (YAGNI for Phase 14).

### 7. Busy: one active call per user

- **Decision**: Active = status in `RINGING|CONNECTING|CONNECTED`. Before start: if **caller** or **callee** already has an active call (any conversation), reject with `CALL_BUSY`. Inbound while callee busy: new call ends `FAILED` (busy) without interrupting the existing call — implement by refusing create for busy callee (caller sees conflict) rather than swapping.
- **Rationale**: Clarification Q3 / FR-009 / SC-006. Conversation-only busy is insufficient when users have multiple DMs.
- **Alternatives considered**: Conversation-scoped busy only; call-waiting / swap (out of scope).

### 8. History: per-conversation, cursor-paginated

- **Decision**: `GET /api/v1/calls?conversationId={uuid}&cursor&limit` — **conversationId required**. Membership check; default limit 20, max 50; cursor `${createdAt.toISOString()}|{id}` (same composite pattern as messages). UI entry from the 1-1 thread only; **no global Calls tab** this phase.
- **Rationale**: Clarification Q4 / FR-005 / SC-007.
- **Alternatives considered**: Global list; nest under `/conversations/:id/calls` (equivalent; prefer query on `/calls` for thin CallsController ownership).

### 9. Media type fixed; in-call mute / camera toggle

- **Decision**: `mediaType` set at `POST /calls` and immutable on the `Call` row. Video call UI: mic mute + camera off/on via LiveKit local track APIs. Voice call: audio only; no “upgrade to video” control. History always shows original type.
- **Rationale**: Clarification Q5 / FR-004.
- **Alternatives considered**: Mid-call type renegotiation; forcing camera always on for video.

### 10. State machine

- **Decision**:
  - Start (peer online, not busy) → `RINGING` → emit incoming; schedule 20s miss.
  - Accept → `CONNECTING` → both get tokens; client marks `CONNECTED` after LiveKit join (`POST .../connected`).
  - Reject (callee, while `RINGING`) → `REJECTED`.
  - Miss timer → `MISSED`.
  - End while connected/connecting → `ENDED`; cancel while ringing (caller) → `FAILED` (cancelled) or dedicated end path leaving terminal status consistent with FR-003.
  - Peer unavailable / config / busy → `FAILED` (or HTTP error without row for busy/config as appropriate — prefer row for peer-unavailable for history consistency when a call id is useful; busy/config may be HTTP-only before insert).
- **Rationale**: FR-003; keep terminal states distinct for SC-003/005/006.
- **Alternatives considered**: Collapsing miss/fail into one status (hurts history clarity).

### 11. Permissions UX

- **Decision**: Video requires camera+mic; voice requires mic. Denial shows clear non-crash error; do not mark peer `MISSED` solely for local permission denial (caller may `end` → `FAILED`).
- **Rationale**: User Story 3; OS permission prompts via LiveKit/WebRTC + app.json usage strings.
- **Alternatives considered**: Silent proceed without tracks (broken UX).

### 12. Dependency pins (at implement)

- **Decision**: Pin exact versions compatible with Expo 58 / Nest 12 in lockfiles; justify in tasks. Rebuild native dev client after plugin add.
- **Rationale**: Constitution III lockfile discipline.
- **Alternatives considered**: Floating `latest`.

## NEEDS CLARIFICATION resolution

All Technical Context items resolved via clarifications + research above. No remaining NEEDS CLARIFICATION blockers for Phase 1 design.
