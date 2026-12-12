---

## description: "Task list for Roadmap Phase 3 — User Profile"

# Tasks: Roadmap Phase 3 — User Profile

**Input**: Design documents from `specs/003-user-profile/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**DEMO MODE (owner 2026-11-29)**: Generate **implementation tasks only**. Exclude all unit,
integration, and E2E testing tasks so a working demo ships first. Constitution VII / spec
FR-015–FR-016 automated tests remain required before the phase is reported complete — add them
in a later pass (or `/speckit-tasks` regenerate with tests) after the demo works. Manual checks
use [quickstart.md](./quickstart.md) sections B–D.

**Organization**: Tasks are grouped by user story so each story can be implemented and verified
independently (manual / Swagger / device).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story from spec.md (US1–US4)
- Paths are relative to the repository root `TrueSee/`

## Path Conventions

- Backend: `TrueSeeBE/src/`, `TrueSeeBE/prisma/`
- Mobile: `TrueSeeFE/app/` (routes only), `TrueSeeFE/src/{domain,application,infrastructure,presentation}/`
- Backend files use ESM `.js` import extensions, as in Phases 1–2

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Owner approval gate, new dependencies, and configuration. Pins from
research.md § Dependency justification.

- [X] T001 Give the owner the pre-implementation report required by Constitution XI, without editing files: current repository structure and stack, phases already done, Phase 3 and its exit criteria (quickstart.md § D), and any conflicts with `prd.md` or the constitution (including the avatar Cloudinary pull-forward). Then confirm that the owner has approved the items in plan.md "Owner approvals requested with this plan"; if any item is rejected, stop and update plan.md and research.md before continuing (Constitution III, XI)
- [X] T002 Add `cloudinary` 2.11.0 (exact) to `TrueSeeBE/package.json` with `npm install --save-exact`, and confirm it loads on Windows (`node -e "import('cloudinary')"`) (research R5, dependency table)
- [X] T003 [P] Install `expo-image-picker` in `TrueSeeFE/` with `npx expo install expo-image-picker` so the version aligns with Expo SDK 58 (~58.0.10); confirm `TrueSeeFE/package.json` / lockfile and note that a native rebuild is required (research R7)
- [X] T004 [P] Add optional `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` to `TrueSeeBE/src/config/env.schema.ts` per research R10 (all absent → signature returns config-missing; all present → valid; partial → `CONFIG_INVALID` at boot)
- [X] T005 [P] Document the `CLOUDINARY_*` variables (placeholders only, no real secrets) in `TrueSeeBE/.env.example` (FR-018)
- [X] T006 [P] Configure `TrueSeeFE/app.json` for `expo-image-picker` (plugin / Android photo library permission as required by the Expo 58 docs) (research R7; contracts/mobile-profile-screens.md)

**Checkpoint**: `npm ci`, `typecheck`, and `lint` still pass in both projects (existing Phase 2 tests may still pass; no new Phase 3 tests in this demo pass).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: User schema extension, shared error/redaction config, auth `me` profile fields,
Users/Uploads module skeletons, and mobile domain + router gate shell. Every story depends on
these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Backend — schema and shared plumbing

- [X] T007 Extend `User` in `TrueSeeBE/prisma/schema.prisma` per data-model.md: add nullable unique `User.username`, nullable `User.displayName`, nullable `User.avatarUrl`, nullable `User.bio`; do **not** add any privacy/visibility column (data-model.md `User`; FR-009)
- [X] T008 Generate migration `TrueSeeBE/prisma/migrations/<timestamp>_user_profile/migration.sql` with `prisma migrate dev --name user_profile --create-only`, review SQL (unique on username allowing multiple NULLs, timestamptz untouched), then apply with `npm run prisma:migrate` (depends on T007)
- [X] T009 [P] Add research R8 codes to `TrueSeeBE/src/common/error-codes.ts`: `USERNAME_INVALID`, `USERNAME_TAKEN`, `DISPLAY_NAME_INVALID`, `BIO_INVALID`, `AVATAR_URL_INVALID`, `UPLOAD_PURPOSE_UNSUPPORTED`, `UPLOAD_CONFIG_MISSING`, `FORBIDDEN`
- [X] T010 [P] Extend `TrueSeeBE/src/logging/redaction.ts` `REDACT_KEYS` for Cloudinary-sensitive names (`api_secret`, `apiSecret`, `signature`, `CLOUDINARY_API_SECRET`, and related) (research R5; Constitution V)

### Backend — auth payload + module skeletons

- [X] T011 Extend the auth user DTO / mapper used by register, login, and `me` in `TrueSeeBE/src/auth/` (`auth.service.ts`, `auth.dto.ts`, and related) so responses include `username`, `displayName`, `avatarUrl`, `bio`, and `createdAt` alongside `id` and `email` (research R3; never return `passwordHash`)
- [X] T012 [P] Create `TrueSeeBE/src/users/users.module.ts` (empty providers/controllers stubs OK) and import it from `TrueSeeBE/src/app.module.ts`
- [X] T013 [P] Create `TrueSeeBE/src/uploads/uploads.module.ts` (empty stubs OK) and import it from `TrueSeeBE/src/app.module.ts`

### Mobile — domain, session user shape, router gate shell

- [X] T014 [P] Implement `TrueSeeFE/src/domain/profile.ts`: presentation types, completeness predicate (`username` and `displayName` both set), validators for username/displayName/bio aligned to data-model.md `User.username` / `User.displayName` / `User.bio`, avatar client rules (JPEG/PNG, ≤ 5 MiB), and `messageForError` maps for profile/upload codes — pure module, no React/Expo/fetch (research R1, R2, R8; FR-003–FR-005, FR-021)
- [X] T015 Extend `TrueSeeFE/src/domain/auth.ts` and `TrueSeeFE/src/infrastructure/secureSessionStore.ts` (and `authStore` user type) so cached `user` carries optional `username`, `displayName`, `avatarUrl`, `bio`, `createdAt` without storing tokens in Zustand (research R3; data-model.md presentation fields)
- [X] T016 Update `TrueSeeFE/src/infrastructure/authApi.ts` parsers for register/login/`me` to accept the extended user object from T011
- [X] T017 Wire Expo Router gate in `TrueSeeFE/app/_layout.tsx` and `TrueSeeFE/app/index.tsx`: after restore/login/register, if profile incomplete → profile-complete route; if complete → `(app)` home; unauthenticated → login (research R2; FR-011a). Add placeholder route file `TrueSeeFE/app/profile-complete.tsx` (or under `(app)` per contracts/mobile-profile-screens.md) that simply shows "Profile complete TBD" so navigation compiles

**Checkpoint**: App still boots; incomplete users can be forced to the placeholder gate route once `me` returns null username; migration applied; modules registered.

---

## Phase 3: User Story 1 — View and edit my profile (Priority: P1) 🎯 MVP

**Goal**: Blocking profile completion + My Profile edit, including optional avatar browse →
Cloudinary signed upload → persist `avatarUrl` (no URL text field).

**Independent Test** (manual): Register/sign in as a Phase 2-style user → land on Profile
Complete → set unique username + display name → reach Home → open My Profile → edit bio /
optional avatar → force-close → values persist; duplicate username rejected (quickstart C1–C4,
C8 if Cloudinary configured).

### Backend — validators, repository, PATCH me, uploads signature

- [X] T018 [P] [US1] Implement pure `normalizeUsername` / `validateUsername` in `TrueSeeBE/src/users/username.ts` citing data-model.md `User.username` (3–30, `[a-z0-9_]`, lowercase storage)
- [X] T019 [P] [US1] Implement pure display-name helpers in `TrueSeeBE/src/users/display-name.ts` citing data-model.md `User.displayName` (trim, 1–50; forbid empty)
- [X] T020 [P] [US1] Implement pure bio helpers in `TrueSeeBE/src/users/bio.ts` citing data-model.md `User.bio` (trim, ≤ 160; empty → null)
- [X] T021 [P] [US1] Implement `assertAllowedAvatarUrl(userId, url)` in `TrueSeeBE/src/users/avatar-url.ts` citing data-model.md `User.avatarUrl` and the Cloudinary allowlist rules (https, cloud name, folder `truesee/avatars/{userId}`)
- [X] T022 [US1] Implement `TrueSeeBE/src/users/users.repository.ts` (find by id; update profile fields; map Prisma `P2002` on username to `USERNAME_TAKEN`) using data-model.md `User` columns (depends on T008)
- [X] T023 [US1] Implement Zod `PatchProfileRequest` in `TrueSeeBE/src/users/users.schemas.ts` and Swagger DTOs matching `contracts/users.openapi.yaml` (partial PATCH; nullable `avatarUrl` / `bio`) (research R4)
- [X] T024 [US1] Implement `TrueSeeBE/src/users/users.service.ts` `updateMe` with partial PATCH rules from research R4: first completion requires both username and displayName when either is still null; cannot clear required fields; optional bio/avatar; cite data-model.md `User.username`, `User.displayName`, `User.avatarUrl`, `User.bio` (depends on T018–T022)
- [X] T025 [US1] Implement `PATCH /api/v1/users/me` in `TrueSeeBE/src/users/users.controller.ts` (bearer only; thin controller) per `contracts/users.openapi.yaml` (depends on T024)
- [X] T026 [US1] Implement `TrueSeeBE/src/uploads/uploads.schemas.ts` + `uploads.service.ts` + `uploads.controller.ts`: `POST /api/v1/uploads/signature` with `purpose: "avatar"` only; sign with `cloudinary` utils; folder `truesee/avatars/{userId}`; return fields from `contracts/uploads.openapi.yaml`; unsupported purpose → `UPLOAD_PURPOSE_UNSUPPORTED`; missing config → `UPLOAD_CONFIG_MISSING` (research R5, R6, R10) (depends on T004, T002)

### Mobile — APIs, avatar upload, Profile Complete, My Profile

- [X] T027 [P] [US1] Implement `TrueSeeFE/src/infrastructure/usersApi.ts` (`patchMe`) against `contracts/users.openapi.yaml` using `authorizedFetch`
- [X] T028 [P] [US1] Implement `TrueSeeFE/src/infrastructure/uploadsApi.ts` (`createAvatarSignature`) against `contracts/uploads.openapi.yaml`
- [X] T029 [US1] Implement `TrueSeeFE/src/infrastructure/cloudinaryUpload.ts` (multipart POST to `uploadUrl` with signed fields; parse `secure_url`; map failures to typed errors) (research R5) (depends on T028)
- [X] T030 [US1] Implement application use cases in `TrueSeeFE/src/application/` (`updateProfile.ts`, `pickAndUploadAvatar.ts`, and gate helper): pick image via image-picker wrapper, validate type/size (FR-021), signature → upload → `patchMe`, then refresh auth user / SecureStore cache (depends on T027, T029, T014–T016)
- [X] T031 [US1] Implement `TrueSeeFE/src/presentation/AvatarPicker.tsx` (thumbnail or placeholder; **no URL text field**; change/clear controls) per contracts/mobile-profile-screens.md
- [X] T032 [US1] Implement `TrueSeeFE/src/presentation/ProfileCompleteScreen.tsx` and wire `TrueSeeFE/app/profile-complete.tsx`: username, displayName, bio, AvatarPicker, Save, Logout (reuse Phase 2 `signOut`); block navigation to Home/Settings until complete (FR-011a, FR-011b) (depends on T017, T030, T031)
- [X] T033 [US1] Implement `TrueSeeFE/src/presentation/ProfileScreen.tsx` and `TrueSeeFE/app/(app)/profile.tsx` for post-gate edit (same fields + read-only id/createdAt); refresh after save (FR-020) (depends on T030, T031)
- [X] T034 [US1] Add navigation from `TrueSeeFE/app/(app)/home.tsx` / `HomeScreen.tsx` to My Profile (Settings link may wait for US3)

**Checkpoint**: MVP demo — incomplete user completes gate; profile edits and optional avatar work on device when Cloudinary env is set.

---

## Phase 4: User Story 2 — Other signed-in user can read public profile fields (Priority: P1)

**Goal**: Authenticated `GET /users/:id` returns presentation fields only (no email, no privacy
field). No other-user mobile screen in this phase (FR-013).

**Independent Test** (manual/Swagger): Two accounts; as B, `GET /users/{A.id}` shows username,
displayName, avatarUrl, bio; unauthenticated → 401; unknown id → 404 (quickstart B3–B5).

- [X] T035 [US2] Implement `getById` in `TrueSeeBE/src/users/users.service.ts` / repository returning `PublicProfile` only (`id`, `username`, `displayName`, `avatarUrl`, `bio`, `createdAt`) citing data-model.md presentation fields; never email or passwordHash (research R11; FR-007)
- [X] T036 [US2] Implement `GET /api/v1/users/:id` in `TrueSeeBE/src/users/users.controller.ts` per `contracts/users.openapi.yaml` (`UNAUTHENTICATED`, `NOT_FOUND`) (depends on T035)
- [X] T037 [P] [US2] Document in Swagger (controller decorators) that the response has no account-level privacy field (SC-008 / FR-009)

**Checkpoint**: Other-user visibility verifiable via Swagger/HTTP without a mobile other-profile UI.

---

## Phase 5: User Story 3 — Account settings with logout (Priority: P2)

**Goal**: Account Settings screen with Logout; incomplete users cannot open Settings (Logout
remains on Profile Complete from US1).

**Independent Test** (manual): Complete profile → Settings → Logout online → Login; incomplete
user cannot open Settings; offline logout blocked (quickstart C5–C7).

- [X] T038 [US3] Implement `TrueSeeFE/src/presentation/SettingsScreen.tsx` and `TrueSeeFE/app/(app)/settings.tsx` with Logout (reuse `signOut` / Phase 2 online rules) and optional read-only email; back navigation to Home/Profile (contracts/mobile-profile-screens.md; FR-011, FR-012)
- [X] T039 [US3] Add Settings navigation from `TrueSeeFE/app/(app)/home.tsx` / `HomeScreen.tsx` (and optionally from Profile); confirm router gate from T017 still blocks Settings while incomplete (FR-011a)
- [X] T040 [US3] Optionally remove or keep Logout on Home; if kept, it MUST call the same `signOut` path as Settings (FR-012)

**Checkpoint**: Settings is the Phase 3 logout home for completed profiles; gate still blocks Settings when incomplete.

---

## Phase 6: User Story 4 — Update only my own profile (Priority: P2)

**Goal**: Only self-update path exists; cross-user update impossible; no privacy field accepted
or stored.

**Independent Test** (manual/Swagger): Only `PATCH /users/me` updates profiles; body with a
privacy field is stripped/rejected and DB has no privacy column (quickstart B6–B7; SC-006,
SC-008).

- [X] T041 [US4] Confirm `TrueSeeBE/src/users/users.schemas.ts` / controller use `additionalProperties: false` (or equivalent Zod `.strict()`) so account-level privacy / visibility keys cannot be persisted (FR-002, FR-009; research R4)
- [X] T042 [US4] Ensure there is no `PATCH /users/:id` (or similar) route in `TrueSeeBE/src/users/users.controller.ts`; only `PATCH /users/me` mutates profile (FR-002; US4)
- [X] T043 [P] [US4] Double-check `TrueSeeBE/prisma/schema.prisma` still has no privacy column after all edits (data-model.md; SC-008)

**Checkpoint**: Ownership and no-User.privacy rules hold for the demo.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Docs, OpenAPI polish, manual quickstart, rebuild note. No automated test tasks in
this demo pass.

- [X] T044 [P] Update `ARCHITECTURE.md` for Phase 3: `UsersModule`, avatar-only `UploadsModule`, profile gate route tree, Cloudinary env (server-only)
- [X] T045 [P] Update `README.md` (and/or `run.md` if used) with how to complete a profile locally and how to set `CLOUDINARY_*` for avatar demo (FR-018); no real secrets
- [X] T046 [P] Ensure Swagger at `/api/docs` lists Users + Uploads signature with bearer auth (`TrueSeeBE/src/app.setup.ts` / controller decorators)
- [ ] T047 Run manual acceptance from `specs/003-user-profile/quickstart.md` sections B–D on API + Android device; record results for the phase completion report (note deferred automated tests)
- [ ] T048 Rebuild the Android Expo dev client after `expo-image-picker` (space-free path as in prior phases) and verify gallery permission + avatar pick on device (SC-010)
- [X] T049 Add a short note under `specs/003-user-profile/` (e.g. in phase report draft or tasks Notes) that Constitution VII test tasks were deferred by owner DEMO MODE 2026-11-29 and must be scheduled before phase-complete sign-off

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately after owner approvals (T001)
- **Foundational (Phase 2)**: Depends on Setup — **blocks all user stories**
- **US1 (Phase 3)**: Depends on Foundational — **MVP**
- **US2 (Phase 4)**: Depends on Foundational; practically after Users module from US1 exists (shares `users.service` / controller)
- **US3 (Phase 5)**: Depends on Foundational + US1 gate (T017/T032) so Settings is only for complete profiles
- **US4 (Phase 6)**: Depends on US1 PATCH implementation (T023–T025)
- **Polish (Phase 7)**: After desired stories (minimum US1 for MVP demo)

### User Story Dependencies

- **US1 (P1)**: After Phase 2 — no dependency on US2–US4
- **US2 (P1)**: After Phase 2; needs `UsersModule` files from US1 (T022+)
- **US3 (P2)**: After US1 gate + Profile Complete Logout (T032)
- **US4 (P2)**: After US1 PATCH contracts (T023–T025)

### Parallel Opportunities

- T003–T006 after T001
- T009–T010; T012–T013; T014 after schema started
- T018–T021 pure validators in parallel
- T027–T028 mobile API clients in parallel once contracts stable
- T044–T046 docs in parallel during polish

---

## Parallel Example: User Story 1

```text
# Pure validators together:
Task: T018 TrueSeeBE/src/users/username.ts
Task: T019 TrueSeeBE/src/users/display-name.ts
Task: T020 TrueSeeBE/src/users/bio.ts
Task: T021 TrueSeeBE/src/users/avatar-url.ts

# Mobile API clients together (after backend routes exist or against contracts):
Task: T027 TrueSeeFE/src/infrastructure/usersApi.ts
Task: T028 TrueSeeFE/src/infrastructure/uploadsApi.ts
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup (approvals + deps + env)
2. Phase 2 Foundational (schema, `me` fields, gate shell)
3. Phase 3 US1 (PATCH me, signature, Profile Complete, My Profile, avatar)
4. **STOP** — demo gate + self profile (+ avatar if Cloudinary set)
5. Then US2 (GET by id) for exit-criterion “others can see fields”
6. Then US3 Settings, US4 ownership hardening, Polish

### Incremental Delivery

1. Setup + Foundational → gate compiles
2. US1 → MVP demo
3. US2 → Swagger other-user read
4. US3 → Settings logout
5. US4 → ownership / no-privacy confirmation
6. Polish → docs + quickstart manual run
7. **Later**: restore automated test tasks before phase-complete (Constitution VII)

### Suggested MVP scope

**US1 only** (T001–T034): blocking gate, edit own profile, optional Cloudinary avatar.

---

## Notes

- [P] = different files, no incomplete-task dependency
- [Story] labels map to spec.md US1–US4
- Field constraints cite data-model.md; do not restate full rules in every task
- No unit/integration/E2E tasks in this file by owner request (2026-11-29)
- Commit after each task or logical group
- Avoid follows, posts, video upload, other-user profile UI (Constitution I)
