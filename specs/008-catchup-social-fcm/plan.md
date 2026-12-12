# Implementation Plan: Close Social Gaps, Confirm Offline Chat, Real Push

**Branch**: `008-catchup-social-fcm` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/008-catchup-social-fcm/spec.md` (clarified 2026-12-06)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Owner-directed catch-up that closes incomplete social gaps, formally confirms Phase 11 offline 1-1 chat, and ships real device push (Phase 13) on **both Android and iOS**.

**Delivery order** (must match demo/quickstart):

1. Post edit/delete (text + visibility only; no media replace)  
2. Video posts ≤ 30 s (media-only allowed; empty text OK when media present)  
3. Offline post create + auto-sync via shared sync queue (extend messenger SQLite/`sync_queue`)  
4. User search  
5. Comment edit/delete  
6. Phase 11 confirmation script + remediations  
7. FCM device tokens + real push for chat messages and like/comment (no preference toggles; social tap → post detail)

Decisions: [research.md](./research.md). Schema: [data-model.md](./data-model.md). Contracts: [contracts/](./contracts/). Validation: [quickstart.md](./quickstart.md).

## Technical Context

**Language/Version**: TypeScript (`strict`) on Node.js 22 LTS (backend) and Expo / React Native (mobile).

**Primary Dependencies**:
- Backend (existing): NestJS 12.x, Prisma 7.x, Zod, nestjs-pino, Cloudinary, Socket.IO.
- Backend (new, justified): `firebase-admin` (or equivalent FCM HTTP v1 client) for server-side push send — Constitution III / PRD Phase 13 FCM.
- Mobile (existing): Expo SDK 58, Expo Router, Zustand, expo-sqlite, NetInfo, socket.io-client, SecureStore, image picker.
- Mobile (new, justified): `expo-notifications` (+ Expo/EAS FCM + APNs credentials) for device push on Android and iOS; video picker/duration via existing Expo media APIs (`expo-image-picker` video or `expo-video` / `expo-av` duration read as already used patterns in chat).

**Storage**:
- PostgreSQL: extend `Post` (`clientPostId`, optional empty text rules), `PostMedia` (`durationSeconds`), `PostComment` (`updatedAt`), new `DevicePushToken`.
- SQLite on device: extend beyond messenger — `local_post` (+ local media paths) and widen `sync_queue` op types for post create/update/delete; keep one sync engine family with messages (Constitution II/IV).

**Testing**:
- Backend Jest: post PATCH/DELETE ownership, idempotent `clientPostId`, video duration reject, media-only create, comment PATCH/DELETE, user search pagination, push-token register/revoke, push-send skip-self / skip-active-conversation rules (unit with mocked FCM).
- Mobile: sync survival (force-close), account isolation; RNTL smoke where feasible; manual Android + iOS push walkthrough per quickstart.
- Phase 11: executable confirmation checklist against existing messenger offline path; fix gaps before marking confirmed.

**Target Platform**: Nest API + Expo Development Build on **Android and iOS** (push acceptance requires both).

**Project Type**: Mobile app + API (`TrueSeeFE` + `TrueSeeBE`).

**Performance Goals**:
- Feed/search/comments cursor pages p95 &lt; 500 ms on seeded data (Constitution IX).
- Offline post auto-sync within 30 s of reachable service in demo (SC-003).
- User search settled query &lt; 2 s (SC-005).

**Constraints**:
- Auth on all new endpoints; ownership/visibility server-enforced.
- Post edit = text + visibility only (clarified).
- Video ≤ 30 s client + server; `VIDEO_DURATION_EXCEEDED`; media-only posts allowed; neither text nor media rejected.
- One Sync Engine / `sync_queue` for posts and messages; `(authorId, clientPostId)` unique.
- Push payloads minimal (no full private bodies); no per-type toggles; social deep link → post detail; message deep link → conversation.
- No deepfake, call rework, or notification-center redesign.
- Principle I multi-phase catch-up: owner override (documented).

**Scale/Scope**:
- Extend Posts, Uploads, Users, Comments (within posts module or thin comments routes), Notifications + new Devices/push-tokens.
- Mobile: create/edit/delete post UI, video compose, offline post queue, search screen, comment edit/delete, push registration + notification response routing.
- Confirm Phase 11; ship Phase 13 FCM.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution version: **1.2.0**.

| Principle | Pre-research | Post-design | Evidence |
| --- | --- | --- | --- |
| I. Phase-Gated Delivery | PASS (justified) | PASS (justified) | Owner-bundled Phases 5–9 gaps + 11 confirm + 13; Complexity Tracking. |
| II. Modular / Clean Layering | PASS | PASS | Nest feature modules; mobile domain → application → infrastructure; single sync engine extended. |
| III. Approved Stack | PASS | PASS | FCM + Expo notifications; no Firestore/RTDB; Cloudinary for media; deps pinned at implement. |
| IV. Offline-First Integrity | PASS | PASS | `clientPostId`, SQLite queue, idempotent unique, REST durability; Phase 11 confirm for messages. |
| V. Security by Default | PASS | PASS | Authz on edit/delete/search/comments; signed uploads; secrets server-only; push tokens per user-device. |
| VI. Privacy / Deepfake | PASS | PASS | No deepfake; push payloads minimal; no account labeling. |
| VII. Test-First Core Logic | PASS | PASS | Idempotency, duration, ownership, visibility, sync, push skip rules tested first. |
| VIII. Code Quality | PASS | PASS | Strict TS; English UI/docs; thin controllers. |
| IX. Performance | PASS | PASS | Cursor pagination + indexes for search/posts/comments. |
| X. Documentation | PASS | PASS | plan/research/data-model/contracts/quickstart; OpenAPI + ARCHITECTURE/.env.example updates at implement. |
| XI. Agent Conduct | PASS | PASS | New deps justified; irreversible choices (FCM admin, schema) owner-approved via this plan. |

**Gate result**: PASS (with documented Principle I owner exception).

## Project Structure

### Documentation (this feature)

```text
specs/008-catchup-social-fcm/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── posts-catchup.openapi.yaml
│   ├── users-search.openapi.yaml
│   ├── devices-push.openapi.yaml
│   ├── mobile-catchup-screens.md
│   └── phase11-confirmation.md
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
TrueSee/
├── TrueSeeBE/
│   ├── prisma/                    # ~ Post, PostMedia, PostComment; + DevicePushToken migration
│   ├── src/
│   │   ├── ~ posts/               # PATCH/DELETE, clientPostId, video duration, media-only text
│   │   ├── ~ uploads/             # post video signature + duration metadata path
│   │   ├── ~ users/               # GET /users/search
│   │   ├── ~ notifications/       # trigger FCM on like/comment (+ message hook)
│   │   ├── + devices/             # push-token register/revoke
│   │   ├── ~ messages/            # emit push on new message when peer not in thread
│   │   └── ~ app.module.ts
│   └── test/                      # integration: posts-edit-delete, posts-video, posts-idempotency,
│                                  # comments-edit-delete, users-search, devices-push-tokens
│
└── TrueSeeFE/
    ├── app/(app)/                 # + search users route; ~ posts compose/detail; ~ comments UI
    ├── src/
    │   ├── domain/                # ~ post, comment, syncQueue op types; + pushRegistration
    │   ├── application/           # ~ posts use cases; + postsSync; ~ messengerSync shared flush;
    │   │                          #   Phase 11 confirm helpers; push register + notification routing
    │   ├── infrastructure/        # ~ postsApi, uploadsApi, sqlite store (+ local_post);
    │   │                          #   + usersSearchApi, devicesApi, pushNotifications
    │   └── presentation/          # edit/delete post, video compose, search, comment edit/delete
    └── app.config / EAS           # FCM + APNs notification credentials (dev client)
```

**Structure Decision**: Keep existing `TrueSeeBE` + `TrueSeeFE` layout. Extend Posts/Uploads/Users/Notifications; add Devices module for tokens. Extend one SQLite DB / sync queue used by messenger rather than a second offline stack. Push send lives server-side (Nest), triggered from Messages and Posts/Notifications services.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Principle I — multi Roadmap Phase catch-up in one feature | Owner `/speckit-specify` + clarify explicitly ordered Phases 5–9 gaps, 11 confirm, 13 FCM | Splitting into 7 sequential specify cycles would block the owner’s catch-up goal; calls already shipped early |
| New runtime deps (`firebase-admin`, `expo-notifications`) | Spec requires real OS push on Android + iOS (not in-app only) | In-app notifications already exist and do not satisfy Phase 13 / SC-008–010 |
| Principle I note — Phase 14 calls already ahead of confirmed Phase 11 | Historical owner pull-forward; this feature closes the gate debt via FR-020–022 | Reworking/removing calls would destroy demoed work; confirmation + remediations is the correct fix |
