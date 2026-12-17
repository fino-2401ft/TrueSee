# Implementation Plan: 1-1 Voice & Video Calls

**Branch**: `007-voice-video-calls` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/007-voice-video-calls/spec.md` (clarified Session 2026-12-06)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Deliver Roadmap Phase 14 1-1 voice/video calling from direct-chat headers using **LiveKit + WebRTC** for media and **Socket.IO `/chat`** for invite signaling. Nest `CallsModule` persists metadata-only `Call` rows, issues short-lived LiveKit JWTs after membership authz, enforces 20s miss timeout, fail-fast peer-unavailable, and one-active-call busy rules. Mobile uses Expo LiveKit RN client, in-call mute/camera controls (type fixed at start), and **per-DM cursor-paginated call history** (no global Calls tab).

Decisions: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript (`strict`) on Node.js 22 LTS (backend + mobile).

**Primary Dependencies**:
- Backend (existing): NestJS 12.6, Prisma 7.10, Zod, Socket.IO `/chat` gateway, Cloudinary (unchanged; not used for call streams).
- Backend (new, justified): `livekit-server-sdk` — Constitution III / PRD LiveKit-only for Phase 14.
- Mobile (existing): Expo SDK 58 / RN 0.88, Expo Router, Zustand, SecureStore, Socket.IO client, messenger Clean Architecture layers.
- Mobile (new, justified): `livekit-client`, `@livekit/react-native`, `@livekit/react-native-webrtc`, `@livekit/react-native-expo-plugin`, `@config-plugins/react-native-webrtc` — Expo-compatible pins at install; **dev client required** (not Expo Go).

**Storage**:
- PostgreSQL: `Call` metadata only (no media blobs / recordings).
- No SQLite call queue (calls require connectivity; Constitution IV offline rules apply to posts/messages, not live media).

**Testing**:
- Backend Jest: DIRECT-only authz, LiveKit all-or-nothing config, ring→MISSED at 20s, peer unavailable → FAILED, per-user busy, accept/reject/end state machine, history scoped by `conversationId` + cursor.
- Mobile: RNTL/smoke for header CTAs + history list; manual two-device LiveKit walkthrough per [quickstart.md](./quickstart.md).

**Target Platform**: Nest API + Android Expo dev-client (iOS optional for demo).

**Project Type**: Mobile app + API (`TrueSeeFE` + `TrueSeeBE`).

**Performance Goals**:
- Invite deliverable online peer: incoming UI within ~2 s on local network.
- History page p95 &lt; 500 ms on seeded data (Constitution IX cursor + indexes).
- LiveKit connect success for demo accounts when env configured (SC-001).

**Constraints**:
- DIRECT conversation members only; no group calls; no recording; no FCM missed-call push; no deepfake on streams; no Cloudinary for call media.
- LiveKit env trio all set or all unset (mirror Cloudinary); start without config → `CALLS_NOT_CONFIGURED`.
- Ring unanswered → `MISSED` at **20 seconds**; undeliverable invite (no Socket.IO session) → immediate `FAILED` / peer unavailable (not `MISSED`).
- At most one active call per user (`RINGING` | `CONNECTING` | `CONNECTED`).
- Call media type fixed at start; video allows mute + camera off/on; no voice→video upgrade.
- Secrets only in server env; tokens short-lived; client branches on error `code`.
- Principle I: Phase 14 after owner-accepted Phase 11 offline chat (feature 006).

**Scale/Scope**:
- Nest `CallsModule` + Prisma `Call` + extend `ChatGateway` with connection occupancy check.
- Mobile: DM header voice/video, IncomingCallHost, CallScreen, per-chat history entry; update ARCHITECTURE.md / `.env.example` / OpenAPI.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution version: **1.0.1**.

| Principle | Pre-research | Post-design | Evidence |
| --- | --- | --- | --- |
| I. Phase-Gated Delivery | PASS (justified) | PASS (justified) | Owner pull-forward Phase 14; 006 offline delivered; FCM/group calls/deepfake out of scope. Complexity Tracking. |
| II. Modular / Clean Layering | PASS | PASS | Nest `CallsModule`; gateway emit + occupancy helper only; mobile domain/application/infrastructure for calls. |
| III. Approved Stack | PASS | PASS | LiveKit + WebRTC + Socket.IO only; no custom signaling SFU; deps pinned at implement. |
| IV. Offline-First Integrity | PASS | PASS | Calls online-only (no call queue); messages/posts offline unchanged; Socket never sole Call durability (REST + Postgres). |
| V. Security by Default | PASS | PASS | Authz on start/accept/token; LiveKit secrets server-side; short-lived JWTs; membership checks. |
| VI. Privacy / Deepfake | PASS | PASS | No deepfake on live streams; metadata-only retention; no account labeling. |
| VII. Test-First Core Logic | PASS | PASS | State machine, busy, peer-unavailable, miss timeout, DIRECT authz tested before/with impl. |
| VIII. Code Quality | PASS | PASS | Strict TS, thin controllers, English docs/UI. |
| IX. Performance | PASS | PASS | Cursor pagination + indexes on Call; list scoped by conversation. |
| X. Documentation | PASS | PASS | plan/research/data-model/contracts/quickstart; ARCHITECTURE + env example in tasks. |
| XI. Agent Conduct | PASS | PASS | New deps justified; no secrets in client; owner clarifications recorded. |

**Gate result**: PASS (with documented Principle I owner exception).

## Project Structure

### Documentation (this feature)

```text
specs/007-voice-video-calls/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── calls.openapi.yaml
│   ├── socket-call-events.md
│   └── mobile-call-screens.md
└── tasks.md             # /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
TrueSee/
├── TrueSeeBE/
│   ├── prisma/ ~schema Call + enums; migration calls_phase14
│   ├── src/
│   │   ├── + calls/           # module, controller, service, repository, schemas, dto
│   │   ├── ~ realtime/        # ChatGateway: emitToUser + isUserConnected(userId)
│   │   ├── ~ config/          # LIVEKIT_URL|API_KEY|API_SECRET all-or-nothing
│   │   ├── ~ common/          # ErrorCode CALL_* additions
│   │   └── ~ app.module.ts
│   └── test/ integration calls-*
│
└── TrueSeeFE/
    ├── app/(app)/ + call/[id].tsx; ~ messenger/[id] history entry (no global calls tab)
    ├── src/
    │   ├── domain/+ call.ts
    │   ├── application/+ calls use cases
    │   ├── infrastructure/+ callsApi, chatSocket call:* handlers
    │   └── presentation/+ CallScreen, IncomingCallHost, CallHistorySheet/Screen (per DM)
    └── ~ app.json LiveKit / WebRTC plugins; registerGlobals in root layout
```

**Structure Decision**: Keep two-project layout. Constitution module name `Calls`. Signaling reuses `/chat` personal rooms (`user:{id}`) — no second Socket.IO namespace. Media path is LiveKit only.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Principle I — Phase 14 before later roadmap polish / with owner Phase 11 acceptance via 006 | Owner `/speckit-specify` + clarify for calls now | Waiting blocks demo of FR-CALL-*; FCM still deferred |
| New runtime deps (LiveKit server + RN SDKs) | Constitution III mandates LiveKit for calls | Custom WebRTC / Agora prohibited |
| Socket.IO room occupancy as “peer available” | Clarified FR-008 without FCM | Always ringing 20s when peer never receives invite fails SC-005 |
