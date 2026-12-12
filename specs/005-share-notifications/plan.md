# Implementation Plan: Share Post to Profile & In-App Notifications

**Branch**: `005-share-notifications` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/005-share-notifications/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Deliver two owner-requested capabilities on the existing mobile + API stack:

1. **Share to profile** — harden `POST /posts/:id/share` into an idempotent share-to-bio action (`PostShare` unique per user–post), expose shared posts on a user’s profile for other signed-in viewers, and keep share counts accurate.
2. **In-app notifications** — add a `NotificationsModule` that records like / comment / share / follow events (never for the actor), serve a paginated inbox with read/unread + mark-all-read, and ship a Notifications screen matching the provided mockup (All/Unread, NEW/EARLIER, typed cards). Wire bottom-nav Notifications to that screen. **No FCM/push**.

Decisions and alternatives: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript (`strict`) on Node.js 22 LTS (backend + mobile).

**Primary Dependencies**:
- Backend: NestJS 12.6, Prisma 7.10, Zod, nestjs-pino (existing).
- Mobile: Expo SDK 58 / React Native 0.88, Expo Router, Zustand (existing).
- New runtime dependencies: none expected.

**Storage**:
- PostgreSQL via Prisma: unique constraint on `PostShare(postId, userId)`; new `Notification` table + indexes/migration.
- No new SQLite tables (online-only for share confirm and notification fetch per spec).

**Testing**:
- Backend Jest unit + integration: share idempotency, profile shares visibility, notification create-on-interaction, list filters, mark read / mark all, auth denial.
- Mobile RNTL: Notifications filters/sections/cards; profile shared-item labeling; share success path.
- Manual two-account device walkthrough per [quickstart.md](./quickstart.md).

**Target Platform**: Nest API; Android Expo dev-client acceptance (iOS optional).

**Project Type**: Mobile app + API (`TrueSeeFE` + `TrueSeeBE`).

**Performance Goals**:
- Share write and notification create path p95 &lt; 300 ms on local demo data.
- Notification list and profile shares list p95 &lt; 500 ms per page on seeded data.
- Notifications UI usable with 50+ items via cursor pagination.

**Constraints**:
- In-app only: no push tokens, no chat notifications, no forensic/mention types.
- Auth required on all share/notification/profile-shares routes.
- Visibility of original posts enforced server-side on share and on open-from-profile/notification.
- Idempotent share per `(userId, postId)`; no self-notifications.
- Cursor pagination with server max page size (Constitution IX).
- Owner-requested pull-forward of share-to-profile + in-app social alerts relative to strict PRD phase order; FCM Phase 13 push remains deferred.

**Scale/Scope**:
- One new backend module (`NotificationsModule`) + Posts/Users/Follows touchpoints.
- One schema migration (`PostShare` uniqueness + `Notification`).
- Mobile: Notifications route/screen, profile shares surface, BottomNav wiring, optional post-detail open from notification.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution version: **1.0.1**.

| Principle | Pre-research | Post-design | Evidence |
| --- | --- | --- | --- |
| I. Phase-Gated, Spec-Driven Delivery | PASS (justified) | PASS (justified) | Owner-initiated `005-share-notifications` spec; FCM/chat push/forensic types explicitly out of scope. See Complexity Tracking. |
| II. Modular Architecture & Clean Layering | PASS | PASS | New `NotificationsModule`; Posts/Follows call notification service via exported API; mobile Presentation → Application → Infrastructure. |
| III. Approved Stack & Dependency Discipline | PASS | PASS | No new runtime dependencies. |
| IV. Offline-First Data Integrity | PASS | PASS | Spec assumes online share/notification; does not alter post/message sync queues. |
| V. Security by Default | PASS | PASS | Auth on all new routes; post visibility on share and shared-post reads; private notification inbox. |
| VI. Privacy & Responsible Deepfake | PASS | PASS | No deepfake/forensic notification types; no account labeling. |
| VII. Test-First for Core Logic | PASS | PASS | Idempotent share, notification fan-in rules, auth/visibility covered by tests first. |
| VIII. Code Quality & Maintainability | PASS | PASS | Strict TS, thin controllers, English docs/UI. |
| IX. Performance, Scalability & Reliability | PASS | PASS | Cursor pagination + indexes on notification and share list queries. |
| X. Documentation & Traceability | PASS | PASS | plan/research/data-model/contracts/quickstart produced. |
| XI. AI Coding Agent Conduct | PASS | PASS | No irreversible stack change; schema additions scoped to this feature. |

**Gate result**: PASS (with documented Principle I owner exception).

## Project Structure

### Documentation (this feature)

```text
specs/005-share-notifications/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── shares-notifications.openapi.yaml
│   └── mobile-share-notifications-screens.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks (not by this command)
```

### Source Code (repository root)

New (`+`) and changed (`~`) paths only:

```text
TrueSee/
├── TrueSeeBE/
│   ├── prisma/
│   │   ├── ~ schema.prisma
│   │   └── + migrations/<ts>_share_notifications/
│   ├── src/
│   │   ├── ~ app.module.ts
│   │   ├── ~ common/error-codes.ts          # if new codes needed
│   │   ├── ~ posts/                         # idempotent share; notify author; get-by-id; visibility
│   │   ├── ~ follows/                       # create FOLLOW notification for followee
│   │   ├── ~ users/                         # profile shares list endpoint (or users controller)
│   │   └── + notifications/
│   │       ├── notifications.module.ts
│   │       ├── notifications.controller.ts
│   │       ├── notifications.service.ts
│   │       ├── notifications.repository.ts
│   │       ├── notifications.schemas.ts
│   │       └── notifications.dto.ts
│   └── test/
│       ├── unit/notifications/...
│       └── integration/
│           ├── + posts-share.spec.ts
│           ├── + users-shares.spec.ts
│           └── + notifications.spec.ts
│
└── TrueSeeFE/
    ├── app/
    │   ├── + (app)/notifications.tsx
    │   └── ~ (app)/...                      # post detail route if needed for deep links
    ├── src/
    │   ├── domain/+ notification.ts, ~ post.ts (shared profile item if needed)
    │   ├── application/+ notifications.ts, ~ posts.ts
    │   ├── infrastructure/+ notificationsApi.ts, ~ postsApi.ts, ~ usersApi.ts
    │   └── presentation/
    │       ├── + NotificationsScreen.tsx
    │       ├── ~ ProfileScreen.tsx / UserProfileScreen.tsx  # shared posts
    │       ├── ~ BottomNav.tsx                              # route to /notifications
    │       └── ~ PostsScreen.tsx                            # share feedback / count
    └── __tests__/ + notifications & share profile behavior
```

**Structure Decision**: Keep the existing two-project layout. Introduce a dedicated Nest `NotificationsModule`. Extend Posts for idempotent share + post detail; expose profile shares under users; fill the existing BottomNav Notifications slot with a real Expo Router screen.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Principle I — work not confined to a single PRD roadmap phase number (touches share after Phase 9 + in-app subset of Phase 13) | Owner explicitly specified both Share-to-bio and Notifications UI in one feature via `/speckit-specify` | Splitting into two roadmap-phase specs would delay the owner-requested demo; FCM/push and chat notifications remain deferred to keep blast radius limited |
