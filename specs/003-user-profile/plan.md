# Implementation Plan: Roadmap Phase 3 — User Profile

**Branch**: `003-user-profile` (work lands on `main`, as in Phases 1–2) | **Date**: 2026-11-29 |
**Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-user-profile/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the
execution workflow.

## Summary

Turn a signed-in account into a presentable identity with a **blocking profile gate**, **My
Profile** / **Account Settings**, and **avatar browse → Cloudinary signed upload** (no URL
field).

**Backend**:
- New `UsersModule`: `GET /api/v1/users/:id`, `PATCH /api/v1/users/me` (profile fields only).
- Extend `User` with `username`, `displayName`, `avatarUrl`, `bio` (no account-level privacy).
- Expand `GET /auth/me` (and login/register user payload) to include profile fields needed for
  the mobile gate.
- New minimal `UploadsModule` (**avatar-only**): `POST /api/v1/uploads/signature` issues
  short-lived Cloudinary signed params; secrets never leave the server. Optional
  `POST /api/v1/uploads/complete` is deferred unless research finds it necessary for URL
  allowlisting — preferred path: validate Cloudinary URL on `PATCH /users/me`.

**Mobile**:
- After restore/login/register: if username or displayName missing → blocking completion screen
  with Logout; else authenticated shell.
- Screens: Profile completion / My Profile (edit + image picker), Account Settings (Logout),
  Home gains navigation to Profile and Settings.
- `expo-image-picker` → signature → direct Cloudinary upload → PATCH profile with returned URL.

Decisions and versions: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 6.0.3 (`strict`) on Node.js 22 LTS. Unchanged.

**Primary Dependencies**:
- **Existing**: NestJS 12.6, Zod 4, Prisma 7.10.1, nestjs-pino 5, Expo SDK 58 / RN 0.88.1,
  Expo Router, Zustand, expo-secure-store, argon2.
- **New backend**: `cloudinary` 2.11.0 (server-side signing only).
- **New mobile**: `expo-image-picker` ~58.0.10 (SDK-aligned).
- Justification: [research.md § Dependency justification](./research.md#dependency-justification-constitution-iii).

**Storage**:
- PostgreSQL 18. One migration alters `User` ([data-model.md](./data-model.md)).
- Cloudinary holds avatar image bytes; PostgreSQL stores only `avatarUrl`.
- Device: SecureStore for auth only; picked image is temporary local URI until upload succeeds.

**Testing**:
- Backend: Jest + Supertest — Users and Uploads signature success/validation/unauth;
  unauthorized PATCH of another user; duplicate username; avatar URL allowlist rejection.
- Mobile: RNTL for gate routing, profile save validation, logout on gate; manual device run for
  picker + Cloudinary (SC-010).

**Target Platform**: Backend Node 22. Android 8.0+ (API 26+) physical device acceptance. iOS
not a gate (SC-009).

**Project Type**: Mobile app + API (two npm projects; unchanged).

**Performance Goals**:
- Profile GET/PATCH p95 under 500 ms locally (Constitution IX).
- Signature endpoint: one crypto sign, no DB write; p95 under 200 ms locally.
- Gate completion on device under 2 minutes without avatar (SC-001); with avatar upload under
  ~3 minutes on a prepared demo (SC-010).

**Constraints**:
- Cloudinary secrets only in server env; mobile bundle has none (Constitution V).
- No `User.privacy` / account-level post visibility (Constitution VI; FR-009).
- Avatar-only upload in Phase 3; post/video media remain Phase 6+ (owner exception recorded in
  Complexity Tracking).
- No follow/posts/chat screens (Constitution I).
- Dev client rebuild after adding `expo-image-picker` (native module).

**Scale/Scope**: 2 user endpoints + 1 upload-signature endpoint; 1 User migration; 2–3 new
screens/routes; ~8 new error codes; Cloudinary env vars (required for avatar demo, optional for
API-only profile text tests with mocked signature).

All Technical Context unknowns are resolved in research R1–R12. No `NEEDS CLARIFICATION`
remains in the plan.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution version: **1.0.1**.

| Principle | Pre-research | Post-design | Evidence |
| --- | --- | --- | --- |
| I. Phase-Gated, Spec-Driven Delivery | PASS* | PASS* | Phase 2 assumed complete; specify → clarify → plan; follows/posts/chat excluded. *Avatar-only Cloudinary pulled from Phase 6 by owner 2026-11-29 — see Complexity Tracking. |
| II. Modular Architecture & Clean Layering | PASS | PASS | `users/` and `uploads/` Nest modules; thin controllers; mobile layers unchanged pattern ([mobile contract](./contracts/mobile-profile-screens.md)) |
| III. Approved Stack & Dependency Discipline | PASS | PASS | Cloudinary already approved stack; `cloudinary` + `expo-image-picker` justified with pins |
| IV. Offline-First Data Integrity | PASS | PASS | No offline queue yet; profile edits require network; failed avatar upload leaves prior URL; schema via Prisma migration |
| V. Security by Default | PASS | PASS | All new routes authenticated; signed uploads; secret redaction; avatar URL allowlist; MIME/size checks |
| VI. Privacy & Responsible Deepfake | PASS | PASS | No account-level privacy field; profile fields always readable when authenticated; no deepfake |
| VII. Test-First for Core Logic | PASS | PASS | Username/displayName/bio validators and avatar URL allowlist unit-tested first; integration covers success/validation/unauth/unauthorized/duplicate; gate UI tests |
| VIII. Code Quality & Maintainability | PASS | PASS | Same strict TS / ESLint / Prettier / LF; UTC timestamps |
| IX. Performance, Scalability & Reliability | PASS | PASS | Unique index on username; no N+1; client upload timeout; no list pagination this phase |
| X. Documentation & Traceability | PASS | PASS | OpenAPI via decorators; README + ARCHITECTURE + `.env.example` for Cloudinary; English |
| XI. AI Coding Agent Conduct | PASS | PASS | Plan stops before tasks/implement; owner approvals listed; no force-push / secret commits |
| Workflow: Git/CI | PASS | PASS | Conventional Commits on `main`; CI gains no new secrets if Cloudinary vars are optional in CI with signature unit-tested via stub |

**Gate result**: PASS with one recorded owner-approved exception (Complexity Tracking).

## Project Structure

### Documentation (this feature)

```text
specs/003-user-profile/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── users.openapi.yaml
│   ├── uploads.openapi.yaml
│   └── mobile-profile-screens.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks (not by this command)
```

### Source Code (repository root)

New (`+`) and changed (`~`) paths only:

```text
TrueSee/
├── ~ README.md
├── ~ ARCHITECTURE.md
│
├── TrueSeeBE/
│   ├── ~ package.json / package-lock.json   # + cloudinary
│   ├── ~ .env.example                       # + CLOUDINARY_*
│   ├── prisma/
│   │   ├── ~ schema.prisma                  # + username, displayName, avatarUrl, bio
│   │   └── + migrations/<ts>_user_profile/
│   ├── src/
│   │   ├── ~ app.module.ts                  # + UsersModule, UploadsModule
│   │   ├── ~ config/env.schema.ts           # + CLOUDINARY_*
│   │   ├── ~ logging/redaction.ts           # + api_secret, cloudinary, signature
│   │   ├── ~ common/error-codes.ts          # + profile/upload codes
│   │   ├── ~ auth/                          # me (+ register/login user) includes profile fields
│   │   ├── + users/
│   │   │   ├── users.module.ts
│   │   │   ├── users.controller.ts          # GET :id, PATCH me
│   │   │   ├── users.service.ts
│   │   │   ├── users.schemas.ts
│   │   │   ├── users.repository.ts
│   │   │   ├── username.ts                  # pure normalize/validate
│   │   │   ├── display-name.ts
│   │   │   ├── bio.ts
│   │   │   └── avatar-url.ts                # allowlist against Cloudinary host/folder
│   │   └── + uploads/
│   │       ├── uploads.module.ts
│   │       ├── uploads.controller.ts        # POST signature (purpose=avatar)
│   │       ├── uploads.service.ts           # cloudinary.utils.api_sign_request
│   │       └── uploads.schemas.ts
│   └── test/
│       ├── unit/users/ …
│       ├── unit/uploads/ …
│       └── integration/
│           ├── + users-get.spec.ts
│           ├── + users-patch-me.spec.ts
│           └── + uploads-signature.spec.ts
│
└── TrueSeeFE/
    ├── ~ package.json / package-lock.json   # + expo-image-picker
    ├── ~ app.json                           # + expo-image-picker plugin / permissions
    ├── ~ app/
    │   ├── ~ _layout.tsx                    # gate: incomplete → /profile/complete
    │   ├── ~ (app)/_layout.tsx              # links to profile + settings
    │   ├── ~ (app)/home.tsx
    │   ├── + (app)/profile.tsx              # My Profile (edit)
    │   ├── + (app)/settings.tsx
    │   └── + (app)/profile-complete.tsx     # blocking gate (+ Logout)
    ├── src/
    │   ├── domain/     + profile.ts (types, codes, validators, messages)
    │   ├── application/+ profileStore helpers, updateProfile, completeProfileGate, pickAndUploadAvatar
    │   ├── infrastructure/+ usersApi.ts, uploadsApi.ts, cloudinaryUpload.ts
    │   └── presentation/+ ProfileScreen, ProfileCompleteScreen, SettingsScreen, AvatarPicker
    └── __tests__/      gate routing, validators, profile save errors
```

**Structure Decision**: Keep two-project layout. `UsersModule` owns profile; `UploadsModule`
owns signing only and is reused later for Phase 6 post media with additional purposes.

## Owner approvals requested with this plan

1. **Pull avatar Cloudinary upload into Phase 3** (clarify answer 2026-11-29) — Complexity
   Tracking exception to PRD Phase 6 timing / Constitution I strict reading.
2. **New runtime dependencies**: `cloudinary` 2.11.0, `expo-image-picker` ~58.0.10
   ([research § Dependency justification](./research.md#dependency-justification-constitution-iii)).
3. **Native rebuild** of the Android dev client after `expo-image-picker`.
4. **Cloudinary account** required for SC-010 device demo; CI may stub signing when env absent.
5. Defaults adopted when clarify stopped early: partial PATCH; email stays on Home; incomplete
   get-by-id returns null presentation fields.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Constitution I / PRD §10.1 Uploads (Phase 6+): introduce avatar-scoped `UploadsModule` + Cloudinary in Phase 3 | Owner explicitly required browse-and-upload avatar with no URL field (2026-11-29). Exit criteria need avatar to display correctly; URL paste is a poor mobile UX. Scope is **avatar images only** (JPEG/PNG ≤ 5 MiB); post/video uploads remain Phase 6+. **Removal deadline: N/A — this is an intentional phase-scope pull-forward, not a temporary hack.** Phase 6 will extend the same module with additional purposes. | Defer avatar UI until Phase 6 leaves Phase 3 unable to meet “avatar displays correctly” without a URL field the owner rejected. Placeholder-only avatar fails the owner’s clarify answer. |
